from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("workflow", "0003_workertask_notification"),
    ]

    operations = [
        migrations.AddField(
            model_name="reportstatushistory",
            name="previous_status",
            field=models.CharField(blank=True, default="", max_length=30),
        ),
        migrations.AddField(
            model_name="reportstatushistory",
            name="reason",
            field=models.TextField(blank=True, default=""),
        ),
    ]
