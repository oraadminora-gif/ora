from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'

    def ready(self):
        import core.signals  # noqa: F401 — connecte les signaux post_save/post_delete
        from core.audit import register_all_audited_models
        register_all_audited_models()
        _log_uncaught_thread_errors()


def _log_uncaught_thread_errors():
    """
    Une erreur non rattrapée dans une tâche de fond (envoi de mail, géocodage...)
    n'apparaît normalement nulle part. On la journalise pour qu'elle déclenche
    une alerte mail comme les autres erreurs.
    """
    import logging
    import threading

    logger = logging.getLogger('ora.threads')
    default_hook = threading.excepthook

    def hook(args):
        if args.exc_type is SystemExit:
            return default_hook(args)
        logger.error(
            "Erreur non rattrapée dans une tâche de fond (%s)",
            getattr(args.thread, 'name', '?'),
            exc_info=(args.exc_type, args.exc_value, args.exc_traceback),
        )

    threading.excepthook = hook
