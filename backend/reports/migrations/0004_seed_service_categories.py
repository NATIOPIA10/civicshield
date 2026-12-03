from django.db import migrations


CATEGORIES = (
    ("electricity", "Electricity"),
    ("water", "Water supply"),
    ("telecom", "Network and telecommunications"),
    ("infrastructure", "Construction and public infrastructure"),
)


def create_service_categories(apps, schema_editor):
    ServiceCategory = apps.get_model("reports", "ServiceCategory")
    for code, name in CATEGORIES:
        ServiceCategory.objects.using(schema_editor.connection.alias).get_or_create(
            code=code,
            defaults={"name": name},
        )


class Migration(migrations.Migration):

    dependencies = [
        ("reports", "0003_alter_user_managers_citizenclarification"),
    ]

    operations = [
        migrations.RunPython(create_service_categories, migrations.RunPython.noop),
    ]
