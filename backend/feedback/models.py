from django.db import models


class ReportFeedback(models.Model):
    report = models.OneToOneField(
        "reports.Report",
        on_delete=models.CASCADE,
        related_name="feedback",
    )
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(rating__gte=1, rating__lte=5),
                name="feedback_rating_between_1_and_5",
            ),
        ]

    def __str__(self):
        return f"Feedback for {self.report_id}: {self.rating}/5"
