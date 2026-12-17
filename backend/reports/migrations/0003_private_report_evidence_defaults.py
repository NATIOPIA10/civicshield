from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("reports", "0002_remove_report_citizen_photo_and_more"),
    ]

    operations = [
        migrations.AlterField(
            model_name="report",
            name="hide_photo",
            field=models.BooleanField(default=True),
        ),
        migrations.AlterField(
            model_name="report",
            name="hide_location",
            field=models.BooleanField(default=True),
        ),
        migrations.AlterField(
            model_name="report",
            name="hide_evidence",
            field=models.BooleanField(default=True),
        ),
    ]
