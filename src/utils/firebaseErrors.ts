function getErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export function mapFirebaseAuthError(error: unknown): string {
  const code = getErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return 'E-posta adresi geçersiz görünüyor. Lütfen kontrol et.';
    case 'auth/user-disabled':
      return 'Bu hesap devre dışı bırakılmış.';
    case 'auth/user-not-found':
      return 'Bu e-posta adresine kayıtlı bir hesap bulunamadı.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-posta veya şifre hatalı. Tekrar dene.';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı dene.';
    case 'auth/weak-password':
      return 'Şifre çok zayıf. En az 6 karakter kullan.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.';
    case 'auth/network-request-failed':
      return 'İnternet bağlantısı yok gibi görünüyor. Bağlantını kontrol et.';
    case 'auth/requires-recent-login':
      return 'Güvenlik için bu işlemden önce çıkış yapıp yeniden giriş yapmalısın.';
    case 'auth/missing-password':
      return 'Lütfen şifreni yaz.';
    case 'auth/operation-not-allowed':
      return 'E-posta/şifre girişi Firebase üzerinde henüz açılmamış.';
    default:
      return 'Bir sorun oluştu. Lütfen biraz sonra tekrar dene.';
  }
}
