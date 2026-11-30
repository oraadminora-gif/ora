from django.db import connection
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    """
    GET /api/health/ — appelée par le service de surveillance (UptimeRobot)
    et par deploy/update.sh. Répond 200 si le serveur et la base de données
    fonctionnent, 503 sinon. Ne renvoie aucune donnée.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:
            return Response({"status": "erreur", "database": "indisponible"}, status=503)
        return Response({"status": "ok"})
