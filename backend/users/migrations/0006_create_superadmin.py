from django.db import migrations


def create_superadmin(apps, schema_editor):
    import os
    from django.contrib.auth.hashers import make_password
    Person = apps.get_model('users', 'Person')
    User = apps.get_model('users', 'User')

    email = os.environ.get('SUPERADMIN_EMAIL', 'superadmin@worklex.com').strip().lower()
    raw_password = os.environ.get('SUPERADMIN_PASSWORD', '').strip() or None
    doc_num = '0000000000'

    person = Person.objects.filter(doc_num=doc_num).first()
    if not person:
        person = Person.objects.filter(email=email).first()

    if person:
        person.email = email
        person.status = 'ACTIVO'
        person.save()
    else:
        person = Person.objects.create(
            email=email,
            # Si SUPERADMIN_PASSWORD aún no está inyectada en migración, se crea con hash inutilizable
            # hasta que el comando 'create_superadmin' sincronice la contraseña desde HashiCorp Vault.
            password=make_password(raw_password),
            doc_type='CC',
            doc_num=doc_num,
            first_name='Super',
            last_name='Admin',
            phone_num=None,
            status='ACTIVO',
        )

    if not User.objects.filter(person=person, role_id='SUPERADMIN').exists():
        User.objects.create(
            person=person,
            role_id='SUPERADMIN',
            status='EN_FORMACION',
            mfa='',
        )


def reverse_superadmin(apps, schema_editor):
    Person = apps.get_model('users', 'Person')
    Person.objects.filter(email='superadmin@worklex.com').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0005_testresult_character'),
    ]

    operations = [
        migrations.RunPython(create_superadmin, reverse_superadmin),
    ]