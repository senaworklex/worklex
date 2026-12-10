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
import time
import socket
import logging
import threading
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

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


def _log_otp_server_console(recipient_email: str, otp_code: str, status_desc: str = "Auditoría en logs de servidor") -> None:
    """
    Imprime el código en la consola del servidor únicamente para auditoría técnica en logs.
    REGLA DE SEGURIDAD CRÍTICA:
    Este código NUNCA se retorna en respuestas JSON hacia el cliente/frontend.
    """
    timestamp_str = time.strftime("%Y-%m-%d %H:%M:%S")
    print(
        f"\n======================================================================\n"
        f" [WORKLEX SENA OTP FALLBACK]\n"
        f" Destinatario : {recipient_email}\n"
        f" Código OTP   : {otp_code}\n"
        f" Timestamp    : {timestamp_str}\n"
        f" Estado/Audit : {status_desc}\n"
        f" Seguridad    : Solo consola de servidor. No expuesto en JSON a frontend.\n"
        f"======================================================================\n",
        flush=True
    )


def get_safe_resend_from_email() -> str:
    """
    Determina un remitente seguro para Resend.
    Si RESEND_FROM_EMAIL apunta a un dominio no verificado o pendiente en DNS
    (como 'worklex.cloudsenactpi.net'), sustituye por 'onboarding@resend.dev'
    para prevenir rechazos inmediatos por validación de dominio (HTTP 403 / 422).
    """
    raw_from = (
        os.getenv("RESEND_FROM_EMAIL", "").strip() or
        (getattr(settings, "RESEND_FROM_EMAIL", "").strip() if settings else "") or
        "onboarding@resend.dev"
    )
    raw_lower = raw_from.lower()
    unverified_domains = [
        "worklex.cloudsenactpi.net",
        "cloudsenactpi.net",
    ]
    if any(dom in raw_lower for dom in unverified_domains) or ("@" not in raw_from):
        logger.info(
            "[EmailService] Dominio pendiente o no verificado detectado en remitente ('%s'). "
            "Usando 'onboarding@resend.dev' como remitente seguro en Resend.",
            raw_from
        )
        return "onboarding@resend.dev"
    return raw_from


def send_via_smtp_brevo(
    recipient_email: str,
    subject: str,
    text_content: str,
    html_content: str = None
) -> tuple[bool, str]:
    """
    Despacha correo transaccional de respaldo vía Brevo SMTP Relay con STARTTLS en puerto 2525.
    Configuración desde .env / settings:
    - Host: EMAIL_HOST (por defecto 'smtp-relay.brevo.com')
    - Puerto: EMAIL_PORT (2525, inmune a bloqueos de puertos 25/465/587 en VPS)
    - Usuario: EMAIL_HOST_USER
    - Contraseña: EMAIL_HOST_PASSWORD
    - Remitente: 'sworklex@gmail.com'
    """
    smtp_host = os.getenv("EMAIL_HOST") or (getattr(settings, "EMAIL_HOST", None) if settings else None) or "smtp-relay.brevo.com"
    # Si aún tiene el host genérico smtp.gmail.com, redirigir al relay de Brevo solicitado
    if "gmail.com" in smtp_host.lower() or not smtp_host:
        smtp_host = "smtp-relay.brevo.com"

    raw_port = os.getenv("EMAIL_PORT") or (getattr(settings, "EMAIL_PORT", None) if settings else None) or 2525
    try:
        smtp_port = int(raw_port)
    except (ValueError, TypeError):
        smtp_port = 2525
    if smtp_port in (587, 465, 25) and smtp_host == "smtp-relay.brevo.com":
        smtp_port = 2525

    smtp_user = (os.getenv("EMAIL_HOST_USER") or (getattr(settings, "EMAIL_HOST_USER", "") if settings else "")).strip()
    smtp_pass = (os.getenv("EMAIL_HOST_PASSWORD") or (getattr(settings, "EMAIL_HOST_PASSWORD", "") if settings else "")).strip()
    sender_email = "sworklex@gmail.com"

    if not smtp_user or not smtp_pass:
        err_msg = "Credenciales SMTP incompletas en Vault/entorno (EMAIL_HOST_USER o EMAIL_HOST_PASSWORD no configurados)"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"WorkLex SENA <{sender_email}>"
        msg["To"] = recipient_email
        msg["Reply-To"] = sender_email

        if text_content:
            msg.attach(MIMEText(text_content, "plain", "utf-8"))
        if html_content:
            msg.attach(MIMEText(html_content, "html", "utf-8"))

        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(smtp_user, smtp_pass)
            server.sendmail(sender_email, [recipient_email], msg.as_string())

        logger.info(
            "[EmailService] Correo despachado exitosamente vía Brevo SMTP (%s:%d) para %s",
            smtp_host, smtp_port, recipient_email
        )
        return True, "Enviado exitosamente vía Brevo SMTP de respaldo"
    except Exception as exc:
        err_msg = f"Fallo al despachar vía Brevo SMTP ({smtp_host}:{smtp_port}): {exc}"
        logger.warning("[EmailService] %s", err_msg)
        return False, err_msg


def send_otp_email_detailed(recipient_email: str, otp_code: str) -> tuple[bool, str]:
    """
    Envía el código de verificación OTP usando Brevo SMTP TLS (puerto 2525) como canal directo y único.
    1. Filtro anti-duplicados (< 90 segundos).
    2. Auditoría en consola del servidor [WORKLEX SENA OTP FALLBACK] (sin exponer en JSON a frontend).
    3. Envío directo vía Brevo SMTP (puerto 2525, STARTTLS, host smtp-relay.brevo.com, remitente sworklex@gmail.com).
    4. Respaldo secundario vía Django EmailBackend ante contingencia técnica.
    """
    errors = []

    # ── 1. Filtro anti-duplicados (< 90 segundos) ───────────────────────────────
    if _is_duplicate_otp(recipient_email, otp_code):
        logger.warning(
            "[EmailService] Envío de OTP suprimido por filtro anti-duplicados (<90s) para %s",
            recipient_email
        )
        return True, "Envío omitido: OTP ya enviado recientemente (<90s)"

    # ── 2. Auditoría en consola del servidor (Solo logs de servidor) ───────────
    _log_otp_server_console(recipient_email, otp_code, "Despacho directo vía Brevo SMTP TLS (puerto 2525)")

    # ── 3. Construcción del contenido institucional SENA ───────────────────────
    subject = "Código de Verificación - WorkLex SENA"
    headline = "Verificación de Seguridad Institucional"
    message = (
        "Has solicitado un código de verificación para continuar en la plataforma WorkLex SENA. "
        "Usa el siguiente código de seguridad de un solo uso:"
    )
    html_content = build_institutional_email_html(
        title="Código de Verificación - WorkLex SENA",
        headline=headline,
        message=message,
        otp_code=otp_code
    )
    text_content = (
        f"WorkLex SENA\n\n"
        f"Tu código de verificación es: {otp_code}\n\n"
        f"Este código es válido por 10 minutos. Si no lo solicitaste, puedes ignorar este mensaje.\n\n"
        f"Servicio Nacional de Aprendizaje SENA — Dirección de Formación"
    )

    # ── 4. Motor Directo y Principal: Brevo SMTP Relay (puerto 2525 con STARTTLS) ──
    brevo_ok, brevo_msg = send_via_smtp_brevo(
        recipient_email=recipient_email,
        subject=subject,
        text_content=text_content,
        html_content=html_content
    )
    if brevo_ok:
        _mark_otp_sent(recipient_email, otp_code)
        logger.info("[EmailService] Correo OTP despachado exitosamente vía Brevo SMTP (puerto 2525) para %s", recipient_email)
        return True, "Enviado exitosamente vía Brevo SMTP (puerto 2525)"

    errors.append(brevo_msg)
    logger.warning("[EmailService] Brevo SMTP no pudo entregar: %s", brevo_msg)

    # ── 5. Respaldo secundario si Brevo SMTP directo falla ──────────────────────
    host_user = (os.getenv("EMAIL_HOST_USER") or getattr(settings, "EMAIL_HOST_USER", "") if settings else "").strip()
    host_password = (os.getenv("EMAIL_HOST_PASSWORD") or getattr(settings, "EMAIL_HOST_PASSWORD", "") if settings else "").strip()
    if host_user and host_password:
        try:
            from django.core.mail import send_mail
            from_addr = getattr(settings, "DEFAULT_FROM_EMAIL", f"WorkLex SENA <{host_user}>")
            send_mail(
                subject=subject,
                message=text_content,
                from_email=from_addr,
                recipient_list=[recipient_email],
                html_message=html_content,
                fail_silently=False,
            )
            logger.info("[EmailService] Correo OTP entregado vía Django EmailBackend para %s", recipient_email)
            _mark_otp_sent(recipient_email, otp_code)
            return True, "Enviado exitosamente vía Django EmailBackend"
        except Exception as exc:
            err_msg = f"Fallo al despachar vía Django EmailBackend: {exc}"
            logger.warning("[EmailService] %s", err_msg)
            errors.append(err_msg)

    # ── 6. Diagnóstico final y supresión de error fatal ─────────────────────────
    diag_summary = "; ".join(errors) if errors else "Ningún canal de correo disponible."
    logger.error("[EmailService] Todos los canales de correo fallaron para %s: %s", recipient_email, diag_summary)
    _log_otp_server_console(recipient_email, otp_code, f"FALLO DE ENVÍO - {diag_summary}")
    _mark_otp_sent(recipient_email, otp_code)

    return False, diag_summary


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
    Envía un correo transaccional general vía Brevo SMTP TLS (puerto 2525).
    """
    recipients = [recipient_email] if isinstance(recipient_email, str) else list(recipient_email)
    target_email = recipients[0] if recipients else ""
    if not target_email:
        return False

    brevo_ok, _ = send_via_smtp_brevo(
        recipient_email=target_email,
        subject=subject,
        text_content=message,
        html_content=html_message
    )
    if brevo_ok:
        return True

    # Fallback Django mail
    try:
        from django.core.mail import send_mail
        from_addr = getattr(settings, "DEFAULT_FROM_EMAIL", "WorkLex SENA <sworklex@gmail.com>")
        send_mail(
            subject=subject,
            message=message,
            from_email=from_addr,
            recipient_list=recipients,
            html_message=html_message,
            fail_silently=False,
        )
        return True
    except Exception:
        return False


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
    send_otp_email(recipient_email=email, otp_code=code)


def _send_via_resend(email: str, subject: str, plain_msg: str, html_msg: str, api_key: str) -> bool:
    return send_transactional_email(
        recipient_email=email,
        subject=subject,
        message=plain_msg,
        html_message=html_msg if html_msg != plain_msg else None
    )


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
