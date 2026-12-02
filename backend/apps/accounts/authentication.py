"""JWT authentication that reads the access token from an httpOnly cookie.

Storing tokens in httpOnly cookies keeps them out of reach of JavaScript (XSS).
Because browsers send cookies automatically, unsafe methods are additionally
protected with Django's CSRF check (double-submit token).
"""

from django.conf import settings
from django.middleware.csrf import CsrfViewMiddleware
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication


class _CSRFCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason


class CookieJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            from_cookie = False
        else:
            raw_token = request.COOKIES.get(settings.JWT_ACCESS_COOKIE)
            from_cookie = True
        if raw_token is None:
            return None

        validated = self.get_validated_token(raw_token)
        user = self.get_user(validated)
        if from_cookie:
            self._enforce_csrf(request)
        return user, validated

    @staticmethod
    def _enforce_csrf(request) -> None:
        check = _CSRFCheck(lambda req: None)
        check.process_request(request)
        reason = check.process_view(request, None, (), {})
        if reason:
            raise exceptions.PermissionDenied(f"CSRF failed: {reason}")
