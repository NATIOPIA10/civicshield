from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("reports", "0003_private_report_evidence_defaults"),
    ]

    operations = [
        migrations.AddField(
            model_name="report",
            name="hide_description",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="report",
            name="hide_area",
            field=models.BooleanField(default=True),
        ),
    ]
