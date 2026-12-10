"""
EmailService - Servicio de despacho de correo para WorkLex SENA.

Arquitectura de entrega resiliente:
1. Resend API REST HTTPS (Puerto 443) con detección de dominios no verificados (como worklex.cloudsenactpi.net).
2. Forzado de IPv4 en urllib3 para mitigar Errno 101 Network is unreachable en contenedores Docker.
3. Respaldo automático inmediato vía Brevo SMTP (puerto 2525) con STARTTLS ante fallos 403, 422 o de red en Resend.
4. Filtro anti-duplicados (ventana de 90 segundos) y registro en consola para auditoría técnica en logs.
5. Compatibilidad total con firmas existentes: send_otp_email, send_otp_email_async,
   send_transactional_email, send_plain_verification_email y build_institutional_email_html.
"""

import os
import re
import time
import socket
import logging
import threading
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import parseaddr

import requests
import urllib3.util.connection

# ── 1. Forzar IPv4 en conexiones salientes urllib3 / requests ─────────────────
# Evita errores '[Errno 101] Network is unreachable' en contenedores Docker
# cuando el entorno carece de enrutamiento IPv6 predeterminado hacia Internet.
try:
    urllib3.util.connection.allowed_gai_family = lambda: socket.AF_INET
except Exception as _gai_exc:
    pass

from django.conf import settings

logger = logging.getLogger(__name__)

# Intentar importar el SDK oficial de Resend si está disponible en el entorno
try:
    import resend
    RESEND_SDK_AVAILABLE = True
except ImportError:
    RESEND_SDK_AVAILABLE = False


# ── Control Anti-duplicados (Ventana de 90 segundos) ───────────────────────────
_sent_otp_tracker: dict[str, float] = {}
_otp_tracker_lock = threading.Lock()


def _is_duplicate_otp(recipient_email: str, otp_code: str) -> bool:
    """
    Verifica si se intentó enviar el mismo código OTP al mismo destinatario
    en una ventana menor a 90 segundos.
    """
    clean_email = (recipient_email or "").lower().strip()
    clean_code = str(otp_code or "").strip()
    key = f"otp_sent:{clean_email}:{clean_code}"
    now = time.time()

    # 1. Chequeo en memoria del proceso
    with _otp_tracker_lock:
        last_sent = _sent_otp_tracker.get(key, 0.0)
        if (now - last_sent) < 90:
            return True

    # 2. Chequeo en caché de Django (si está configurada y accesible)
    try:
        from django.core.cache import cache
        if cache.get(key):
            return True
    except Exception:
        pass

    return False


def _mark_otp_sent(recipient_email: str, otp_code: str) -> None:
    """
    Registra el envío de un OTP en memoria y en caché de Django con TTL de 90 segundos.
    """
    clean_email = (recipient_email or "").lower().strip()
    clean_code = str(otp_code or "").strip()
    key = f"otp_sent:{clean_email}:{clean_code}"
    now = time.time()

    with _otp_tracker_lock:
        _sent_otp_tracker[key] = now
        # Limpieza periódica de claves expiradas (> 300s)
        expired = [k for k, t in _sent_otp_tracker.items() if (now - t) > 300]
        for k in expired:
            _sent_otp_tracker.pop(k, None)

    try:
        from django.core.cache import cache
        cache.set(key, True, timeout=90)
    except Exception:
        pass


_SECRET_PATTERN = re.compile(
    r"(?i)(bearer\s+[a-z0-9._\-+=]+|api[-_]?key[\s:=]+[a-z0-9._\-+=]+|xkeysib-[a-z0-9\-]+|xsmtpsib-[a-z0-9\-]+|re_[a-z0-9_]+|SG\.[a-z0-9._\-]+)"
)
_EMPTY_MARKERS = {"", "<no value>", "<nil>", "null", "none"}


def _get_mail_setting(key: str, default: str = "") -> str:
    """
    Resuelve un parámetro de correo priorizando settings (Vault -> .env) y os.environ,
    ignorando cadenas vacías o marcadores sin valor (<no value>).
    """
    candidates = []
    if settings is not None:
        candidates.append(getattr(settings, key, None))
    candidates.append(os.getenv(key))
    for raw in candidates:
        if raw is None:
            continue
        val = str(raw).strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
            val = val[1:-1].strip()
        if val and val.lower() not in _EMPTY_MARKERS:
            return val
    return default


def _get_mail_bool(key: str, default: bool = False) -> bool:
    if settings is not None and hasattr(settings, key):
        val = getattr(settings, key)
        if isinstance(val, bool):
            return val
    raw = os.getenv(key)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _get_mail_int(key: str, default: int) -> int:
    raw = _get_mail_setting(key, "")
    if not raw:
        return default
    try:
        return int(raw)
    except (ValueError, TypeError):
        return default


def sanitize_mail_error(err: object) -> str:
    """
    Redacta cualquier credencial o token sensible (SMTP password, API keys, Bearer)
    antes de registrar un error en logs o devolver diagnósticos internos.
    """
    text = str(err or "").strip()
    if not text:
        return "Error desconocido en proveedor de correo"
    for secret_key in ("EMAIL_HOST_PASSWORD", "BREVO_API_KEY", "RESEND_API_KEY", "SENDGRID_API_KEY"):
        secret_val = _get_mail_setting(secret_key, "")
        if secret_val and len(secret_val) >= 4 and secret_val in text:
            text = text.replace(secret_val, "[REDACTED]")
    text = _SECRET_PATTERN.sub("[REDACTED]", text)
    return text[:400]


def _log_otp_server_console(recipient_email: str, otp_code: str, status_desc: str = "Auditoría en logs de servidor") -> None:
    """
    Registra auditoría de envío OTP en logs del servidor.
    REGLA DE SEGURIDAD CRÍTICA:
    - NUNCA se expone en respuestas JSON al cliente.
    - En producción (DEBUG=False) NO imprime el código OTP en texto plano ni secretos.
    """
    is_debug = bool(getattr(settings, "DEBUG", False)) if settings else False
    safe_status = sanitize_mail_error(status_desc)
    if is_debug:
        timestamp_str = time.strftime("%Y-%m-%d %H:%M:%S")
        print(
            f"\n======================================================================\n"
            f" [WORKLEX SENA OTP DEV AUDIT]\n"
            f" Destinatario : {recipient_email}\n"
            f" Código OTP   : {otp_code}\n"
            f" Timestamp    : {timestamp_str}\n"
            f" Estado       : {safe_status}\n"
            f"======================================================================\n",
            flush=True
        )
    else:
        logger.info("[EmailService] Auditoría OTP para %s | Estado: %s", recipient_email, safe_status)


def get_safe_resend_from_email() -> str:
    """
    Determina un remitente seguro para Resend.
    Si RESEND_FROM_EMAIL apunta a un dominio no verificado o pendiente en DNS
    (como 'worklex.cloudsenactpi.net'), sustituye por 'onboarding@resend.dev'
    para prevenir rechazos inmediatos por validación de dominio (HTTP 403 / 422).
    """
    raw_from = _get_mail_setting("RESEND_FROM_EMAIL", "WorkLex SENA <onboarding@resend.dev>")
    raw_lower = raw_from.lower()
    unverified_domains = [
        "worklex.cloudsenactpi.net",
        "cloudsenactpi.net",
    ]
    if any(dom in raw_lower for dom in unverified_domains) or ("@" not in raw_from):
        logger.info(
            "[EmailService] Dominio pendiente o no verificado detectado en remitente Resend. "
            "Usando 'onboarding@resend.dev' como remitente seguro."
        )
        return "WorkLex SENA <onboarding@resend.dev>"
    return raw_from


def send_via_smtp_brevo(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None
) -> tuple[bool, str]:
    """
    Despacha correo vía SMTP respetando las variables configuradas en Vault / .env:
    EMAIL_HOST, EMAIL_PORT, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD,
    EMAIL_USE_TLS, EMAIL_USE_SSL, EMAIL_TIMEOUT, DEFAULT_FROM_EMAIL y DEFAULT_REPLY_TO_EMAIL.
    """
    smtp_host = _get_mail_setting("EMAIL_HOST", "smtp-relay.brevo.com")
    smtp_port = _get_mail_int("EMAIL_PORT", 2525)
    smtp_timeout = _get_mail_int("EMAIL_TIMEOUT", 10)
    use_ssl = _get_mail_bool("EMAIL_USE_SSL", default=(smtp_port == 465))
    use_tls = _get_mail_bool("EMAIL_USE_TLS", default=(not use_ssl))
    if use_ssl and use_tls:
        use_tls = False

    smtp_user = _get_mail_setting("EMAIL_HOST_USER", "")
    smtp_pass = _get_mail_setting("EMAIL_HOST_PASSWORD", "")

    if not smtp_host or not smtp_user or not smtp_pass:
        return False, "SMTP omitido: credenciales incompletas (EMAIL_HOST/EMAIL_HOST_USER/EMAIL_HOST_PASSWORD)"

    default_from = _get_mail_setting("DEFAULT_FROM_EMAIL", f"WorkLex SENA <{smtp_user}>")
    _, envelope_from = parseaddr(default_from)
    if not envelope_from:
        envelope_from = _get_mail_setting("BREVO_SENDER_EMAIL", smtp_user)
        default_from = f"WorkLex SENA <{envelope_from}>"
    reply_to = _get_mail_setting("DEFAULT_REPLY_TO_EMAIL", envelope_from)

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = default_from
        msg["To"] = recipient_email
        msg["Reply-To"] = reply_to

        if text_content:
            msg.attach(MIMEText(text_content, "plain", "utf-8"))
        if html_content:
            msg.attach(MIMEText(html_content, "html", "utf-8"))

        if use_ssl:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=smtp_timeout) as server:
                server.ehlo()
                server.login(smtp_user, smtp_pass)
                server.sendmail(envelope_from, [recipient_email], msg.as_string())
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=smtp_timeout) as server:
                server.ehlo()
                if use_tls:
                    server.starttls()
                    server.ehlo()
                server.login(smtp_user, smtp_pass)
                server.sendmail(envelope_from, [recipient_email], msg.as_string())

        logger.info(
            "[EmailService] Correo despachado exitosamente vía SMTP (%s:%d, tls=%s, ssl=%s) para %s",
            smtp_host, smtp_port, use_tls, use_ssl, recipient_email
        )
        return True, f"Enviado exitosamente vía SMTP ({smtp_host}:{smtp_port})"
    except Exception as exc:
        err_msg = f"Fallo SMTP ({smtp_host}:{smtp_port}): {sanitize_mail_error(exc)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg


def send_via_brevo_api(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None
) -> tuple[bool, str]:
    """Despacha correo mediante Brevo Transactional Email API v3 (HTTPS 443)."""
    api_key = _get_mail_setting("BREVO_API_KEY", "")
    if not api_key:
        return False, "Brevo API omitido: BREVO_API_KEY no configurada"

    sender_email = _get_mail_setting("BREVO_SENDER_EMAIL", _get_mail_setting("EMAIL_HOST_USER", "sworklex@gmail.com"))
    sender_name = _get_mail_setting("BREVO_SENDER_NAME", "WorkLex SENA")
    timeout = _get_mail_int("EMAIL_TIMEOUT", 10)

    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": recipient_email}],
        "subject": subject,
        "textContent": text_content or "",
    }
    if html_content:
        payload["htmlContent"] = html_content

    try:
        resp = requests.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={"api-key": api_key, "Content-Type": "application/json", "Accept": "application/json"},
            json=payload,
            timeout=timeout,
        )
        if 200 <= resp.status_code < 300:
            logger.info("[EmailService] Correo despachado exitosamente vía Brevo HTTPS API para %s", recipient_email)
            return True, "Enviado exitosamente vía Brevo HTTPS API"
        err_msg = f"Fallo Brevo API (HTTP {resp.status_code}): {sanitize_mail_error(resp.text)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg
    except Exception as exc:
        err_msg = f"Fallo Brevo API: {sanitize_mail_error(exc)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg


def send_via_resend_api(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None
) -> tuple[bool, str]:
    """Despacha correo mediante Resend REST API (HTTPS 443)."""
    api_key = _get_mail_setting("RESEND_API_KEY", "")
    if not api_key:
        return False, "Resend API omitido: RESEND_API_KEY no configurada"

    from_email = get_safe_resend_from_email()
    timeout = _get_mail_int("EMAIL_TIMEOUT", 10)
    payload = {
        "from": from_email,
        "to": [recipient_email],
        "subject": subject,
        "text": text_content or "",
    }
    if html_content:
        payload["html"] = html_content

    try:
        resp = requests.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=timeout,
        )
        if 200 <= resp.status_code < 300:
            logger.info("[EmailService] Correo despachado exitosamente vía Resend HTTPS API para %s", recipient_email)
            return True, "Enviado exitosamente vía Resend HTTPS API"
        err_msg = f"Fallo Resend API (HTTP {resp.status_code}): {sanitize_mail_error(resp.text)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg
    except Exception as exc:
        err_msg = f"Fallo Resend API: {sanitize_mail_error(exc)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg


def send_via_sendgrid_api(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None
) -> tuple[bool, str]:
    """Despacha correo mediante SendGrid Mail Send v3 API (HTTPS 443)."""
    api_key = _get_mail_setting("SENDGRID_API_KEY", "")
    if not api_key:
        return False, "SendGrid API omitido: SENDGRID_API_KEY no configurada"

    raw_from = _get_mail_setting("SENDGRID_FROM_EMAIL", _get_mail_setting("DEFAULT_FROM_EMAIL", "sworklex@gmail.com"))
    from_name, from_addr = parseaddr(raw_from)
    from_addr = from_addr or raw_from
    timeout = _get_mail_int("EMAIL_TIMEOUT", 10)

    content = []
    if text_content:
        content.append({"type": "text/plain", "value": text_content})
    if html_content:
        content.append({"type": "text/html", "value": html_content})

    payload = {
        "personalizations": [{"to": [{"email": recipient_email}]}],
        "from": {"email": from_addr, "name": from_name or "WorkLex SENA"},
        "subject": subject,
        "content": content or [{"type": "text/plain", "value": ""}],
    }

    try:
        resp = requests.post(
            "https://api.sendgrid.com/v3/mail/send",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=timeout,
        )
        if 200 <= resp.status_code < 300:
            logger.info("[EmailService] Correo despachado exitosamente vía SendGrid HTTPS API para %s", recipient_email)
            return True, "Enviado exitosamente vía SendGrid HTTPS API"
        err_msg = f"Fallo SendGrid API (HTTP {resp.status_code}): {sanitize_mail_error(resp.text)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg
    except Exception as exc:
        err_msg = f"Fallo SendGrid API: {sanitize_mail_error(exc)}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg


def _dispatch_with_fallbacks(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None,
    skip_django_backend: bool = False,
) -> tuple[bool, str]:
    """
    Ejecuta la cadena ordenada de proveedores configurados:
    1. SMTP directo (EMAIL_HOST/EMAIL_PORT/TLS|SSL)
    2. Brevo HTTPS API v3 (BREVO_API_KEY)
    3. Resend HTTPS API (RESEND_API_KEY)
    4. SendGrid HTTPS API v3 (SENDGRID_API_KEY)
    5. Django EmailBackend (solo si no se probó previamente y está configurado)
    """
    errors: list[str] = []

    providers = [
        ("SMTP", bool(_get_mail_setting("EMAIL_HOST_USER") and _get_mail_setting("EMAIL_HOST_PASSWORD")), send_via_smtp_brevo),
        ("Brevo API", bool(_get_mail_setting("BREVO_API_KEY")), send_via_brevo_api),
        ("Resend API", bool(_get_mail_setting("RESEND_API_KEY")), send_via_resend_api),
        ("SendGrid API", bool(_get_mail_setting("SENDGRID_API_KEY")), send_via_sendgrid_api),
    ]

    for provider_name, is_configured, sender_fn in providers:
        if not is_configured:
            continue
        ok, msg = sender_fn(
            recipient_email=recipient_email,
            subject=subject,
            text_content=text_content,
            html_content=html_content,
        )
        if ok:
            return True, msg
        errors.append(f"{provider_name}: {sanitize_mail_error(msg)}")

    # Respaldo final vía Django EmailBackend (ej. console/locmem o backend custom)
    if not skip_django_backend:
        email_backend = _get_mail_setting("EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend")
        is_smtp_backend = "smtp" in email_backend.lower()
        has_smtp_creds = bool(_get_mail_setting("EMAIL_HOST_USER") and _get_mail_setting("EMAIL_HOST_PASSWORD"))
        if (not is_smtp_backend) or has_smtp_creds:
            try:
                from django.core.mail import send_mail
                from_addr = _get_mail_setting("DEFAULT_FROM_EMAIL", "WorkLex SENA <sworklex@gmail.com>")
                send_mail(
                    subject=subject,
                    message=text_content,
                    from_email=from_addr,
                    recipient_list=[recipient_email],
                    html_message=html_content,
                    fail_silently=False,
                )
                logger.info("[EmailService] Correo entregado vía Django EmailBackend para %s", recipient_email)
                return True, "Enviado exitosamente vía Django EmailBackend"
            except Exception as exc:
                err_msg = f"Django EmailBackend: {sanitize_mail_error(exc)}"
                logger.warning("[EmailService] %s", err_msg)
                errors.append(err_msg)

    if not errors:
        return False, "Ningún proveedor de correo configurado en Vault ni .env (EMAIL_HOST_PASSWORD / BREVO_API_KEY / RESEND_API_KEY / SENDGRID_API_KEY)."
    return False, "; ".join(errors)


def send_otp_email_detailed(
    recipient_email: str,
    otp_code: str,
    subject: str = None,
    text_content: str = None,
    html_content: str = None,
    skip_django_backend: bool = False,
) -> tuple[bool, str]:
    """
    Envía el código de verificación OTP con cadena de proveedores resiliente:
    1. Filtro anti-duplicados (< 90 segundos) solo sobre envíos exitosos.
    2. Cadena SMTP -> Brevo API -> Resend API -> SendGrid API -> Django EmailBackend.
    3. Auditoría segura en logs (sin exponer secretos ni OTP en producción).
    """
    if _is_duplicate_otp(recipient_email, otp_code):
        logger.warning(
            "[EmailService] Envío de OTP suprimido por filtro anti-duplicados (<90s) para %s",
            recipient_email
        )
        return True, "Envío omitido: OTP ya enviado recientemente (<90s)"

    final_subject = subject or "Código de Verificación - WorkLex SENA"
    if not html_content:
        html_content = build_institutional_email_html(
            title="Código de Verificación - WorkLex SENA",
            headline="Verificación de Seguridad Institucional",
            message=(
                "Has solicitado un código de verificación para continuar en la plataforma WorkLex SENA. "
                "Usa el siguiente código de seguridad de un solo uso:"
            ),
            otp_code=otp_code
        )
    if not text_content:
        text_content = (
            f"WorkLex SENA\n\n"
            f"Tu código de verificación es: {otp_code}\n\n"
            f"Este código es válido por 10 minutos. Si no lo solicitaste, puedes ignorar este mensaje.\n\n"
            f"Servicio Nacional de Aprendizaje SENA — Dirección de Formación"
        )

    ok, detail = _dispatch_with_fallbacks(
        recipient_email=recipient_email,
        subject=final_subject,
        text_content=text_content,
        html_content=html_content,
        skip_django_backend=skip_django_backend,
    )
    if ok:
        _mark_otp_sent(recipient_email, otp_code)
        _log_otp_server_console(recipient_email, otp_code, detail)
        return True, detail

    safe_detail = sanitize_mail_error(detail)
    logger.error("[EmailService] Todos los canales de correo fallaron para %s: %s", recipient_email, safe_detail)
    _log_otp_server_console(recipient_email, otp_code, f"FALLO DE ENVÍO - {safe_detail}")
    return False, safe_detail


def send_otp_email(recipient_email: str, otp_code: str) -> bool:
    """
    Envía el código de verificación OTP mediante la cadena de proveedores configurada.
    Wrapper compatible que devuelve True/False.
    """
    success, _ = send_otp_email_detailed(recipient_email, otp_code)
    return success


def send_otp_email_async(recipient_email: str, otp_code: str) -> threading.Thread:
    """
    Envía el código OTP de forma asíncrona en un hilo secundario no bloqueante.
    Mantiene compatibilidad con users.services.__init__.
    """
    thread = threading.Thread(
        target=send_otp_email,
        args=(recipient_email, otp_code),
        daemon=True,
    )
    thread.start()
    return thread


def send_transactional_email(
    recipient_email: str,
    subject: str,
    message: str,
    html_message: str = None
) -> bool:
    """
    Envía un correo transaccional general con fallback limpio entre SMTP y APIs HTTPS configuradas.
    """
    recipients = [recipient_email] if isinstance(recipient_email, str) else list(recipient_email)
    recipients = [r.strip() for r in recipients if r and str(r).strip()]
    if not recipients:
        return False

    all_ok = True
    for target in recipients:
        ok, _ = _dispatch_with_fallbacks(
            recipient_email=target,
            subject=subject,
            text_content=message,
            html_content=html_message,
        )
        if not ok:
            all_ok = False
    return all_ok


def send_plain_verification_email(
    user_email: str,
    codigo_verificacion: str,
    first_name: str = "Usuario"
) -> bool:
    """
    Envío de verificación en texto plano mediante el servicio de correo activo.
    """
    return send_otp_email(recipient_email=user_email, otp_code=codigo_verificacion)


def _send_otp_task(email: str, code: str, subject: str, plain_msg: str, html_msg: str, reason: str = ""):
    send_otp_email_detailed(
        recipient_email=email,
        otp_code=code,
        subject=subject,
        text_content=plain_msg,
        html_content=html_msg,
    )


def _send_via_resend(email: str, subject: str, plain_msg: str, html_msg: str, api_key: str) -> bool:
    if api_key and not _get_mail_setting("RESEND_API_KEY"):
        os.environ["RESEND_API_KEY"] = api_key
    ok, _ = send_via_resend_api(
        recipient_email=email,
        subject=subject,
        text_content=plain_msg,
        html_content=html_msg if html_msg != plain_msg else None,
    )
    return ok


def build_institutional_email_html(
    title: str,
    headline: str,
    message: str,
    otp_code: str = None,
    warning: str = None
) -> str:
    """
    Construye una plantilla de correo electrónico HTML institucional SENA / WorkLex
    con paleta oficial (Verde #39A900, Azul Marino #00324D) y diseño responsive.
    """
    otp_block = ""
    if otp_code:
        otp_block = f"""
        <div style="margin: 28px 0; text-align: center;">
          <div style="display: inline-block; background-color: #f0fdf4; border: 2px dashed #39A900; border-radius: 12px; padding: 18px 32px;">
            <p style="margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #15803d; letter-spacing: 1.5px;">Código de Verificación Seguro</p>
            <p style="margin: 0; font-family: 'Courier New', Courier, monospace, sans-serif; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #00324D;">{otp_code}</p>
          </div>
          <p style="margin: 8px 0 0 0; font-size: 12px; color: #64748b;">Válido únicamente durante los próximos <strong>10 minutos</strong>.</p>
        </div>
        """

    warning_block = ""
    if warning:
        warning_block = f"""
        <div style="margin-top: 20px; padding: 12px 16px; background-color: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 6px; font-size: 12px; color: #92400e; line-height: 1.5;">
          <strong>Nota de seguridad:</strong> {warning}
        </div>
        """
    else:
        warning_block = """
        <div style="margin-top: 20px; padding: 12px 16px; background-color: #f8fafc; border-left: 4px solid #94a3b8; border-radius: 6px; font-size: 12px; color: #475569; line-height: 1.5;">
          <strong>Seguridad:</strong> Nunca compartas este código con terceros ni con personal no autorizado. El equipo de soporte SENA jamás te solicitará tu código por teléfono ni redes sociales.
        </div>
        """

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 580px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;" cellspacing="0" cellpadding="0">
          <!-- Encabezado Institucional -->
          <tr>
            <td style="background-color: #00324D; padding: 24px 30px; text-align: left; border-bottom: 4px solid #39A900;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <span style="font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: 0.5px;">Work<span style="color: #39A900;">Lex</span> <span style="font-size: 13px; font-weight: 600; color: #93c5fd; background: rgba(255,255,255,0.12); padding: 3px 8px; border-radius: 6px; margin-left: 6px;">SENA</span></span>
                  </td>
                  <td align="right">
                    <span style="font-size: 11px; font-weight: 700; color: #e2e8f0; text-transform: uppercase; letter-spacing: 1px;">Dirección de Formación</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Contenido Principal -->
          <tr>
            <td style="padding: 32px 30px 24px 30px;">
              <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 700; color: #00324D; line-height: 1.3;">{headline}</h1>
              <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">{message}</p>
              {otp_block}
              {warning_block}
            </td>
          </tr>
          <!-- Pie de Página Institucional -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0 0 4px 0; font-size: 11px; font-weight: 600; color: #64748b;">Servicio Nacional de Aprendizaje SENA — Colombia</p>
              <p style="margin: 0 0 8px 0; font-size: 11px; color: #94a3b8;">Plataforma Institucional de Bilingüismo y Evaluación Lingüística Adaptativa</p>
              <p style="margin: 0; font-size: 10px; color: #cbd5e1;">Este es un mensaje generado automáticamente por el sistema de seguridad WorkLex SENA. Por favor, no respondas a este correo.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""
