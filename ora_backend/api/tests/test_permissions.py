from rest_framework.test import APIRequestFactory, APITestCase
from api.tests.factories import UserFactory, CNMemberFactory, AnimateurFactory, MentorFactory
from api.permissions import IsACP, IsAP, IsCN, IsMentor

class TestPermissions(APITestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.cn = CNMemberFactory().user
        self.ap = AnimateurFactory(is_acp=False, is_ap=True).user
        self.mentor = MentorFactory().user
        self.acp = AnimateurFactory(is_acp=True, is_ap=False).user
        self.user_simple = UserFactory()   # ← ajouté

    def test_is_cn(self):
        permission = IsCN()
        request = self.factory.get('/')
        request.user = self.cn   # ← correction (au lieu de self.cn_user)
        self.assertTrue(permission.has_permission(request, None))
        request.user = self.acp
        self.assertFalse(permission.has_permission(request, None))
        # etc.

    def test_is_ap(self):
        # L'ACP hérite des droits de l'AP ; un mentor ou un simple compte non.
        permission = IsAP()
        request = self.factory.get('/')
        for user, attendu in [(self.ap, True), (self.acp, True),
                              (self.mentor, False), (self.user_simple, False)]:
            request.user = user
            self.assertEqual(permission.has_permission(request, None), attendu)

    def test_is_acp(self):
        permission = IsACP()
        request = self.factory.get('/')
        request.user = self.acp
        self.assertTrue(permission.has_permission(request, None))
        request.user = self.ap
        self.assertFalse(permission.has_permission(request, None))
        # etc.

    def test_is_mentor(self):
        permission = IsMentor()
        request = self.factory.get('/')
        request.user = self.mentor
        self.assertTrue(permission.has_permission(request, None))
        request.user = self.user_simple   # ← correction (au lieu de self.user_simple? déjà bon)
        self.assertFalse(permission.has_permission(request, None))