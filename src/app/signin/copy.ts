import type { Lang } from '@/lib/contract';

/** The words of sign-in, the first setup and the invitation. */
const en = {
  aside: {
    title: 'Your day at the studio, in one place.',
    points: {
      schedule: 'Day and week schedule',
      visits: 'Check clients in and record visits',
      hours: 'Working hours and time off',
    },
  },
  fields: {
    name: 'Your name',
    email: 'Work email',
    current: 'Password',
    chosen: 'New password',
    chosenHint: 'At least 10 characters.',
    reveal: 'Show password',
  },
  signIn: {
    title: 'Staff sign in',
    lead: 'Accounts are created by invitation from the studio lead.',
    submit: 'Sign in',
    wrong: 'Wrong email or password.',
    wrongBody: 'Check both and try again.',
    forgot: 'Forgot password?',
  },
  forgot: {
    title: 'Reset your password',
    lead: 'We’ll email a reset link to your work address.',
    submit: 'Send reset link',
    sent: 'Check your inbox.',
    sentBody: 'If {email} has a {studio} account, a reset link is on its way. It expires in 1 hour.',
    body: 'Ask a studio administrator for a new invitation link. They make one for you under Admin, in the staff section.',
    then: 'Open the link and choose a new password. Your visits and hours stay as they are.',
    back: 'Back to sign in',
  },
  setup: {
    title: 'Set up the studio',
    lead: 'Create the first administrator. You can invite the rest of the team afterwards.',
    submit: 'Create administrator',
    done: 'The first administrator already exists, so this page is closed.',
    toSignIn: 'Go to sign in',
  },
  invite: {
    title: 'Choose your password',
    lead: 'It opens your studio account.',
    submit: 'Save password and sign in',
    bad: 'This link does not work.',
    badBody: 'It may have expired or been used already. Ask a studio administrator for a new one.',
  },
};

export type AccessWords = typeof en;

const tr: AccessWords = {
  aside: {
    title: 'Stüdyodaki gününüz tek yerde.',
    points: {
      schedule: 'Günlük ve haftalık takvim',
      visits: 'Müşteri girişi ve ziyaret kaydı',
      hours: 'Çalışma saatleri ve izinler',
    },
  },
  fields: {
    name: 'Adınız',
    email: 'İş e-postası',
    current: 'Parola',
    chosen: 'Yeni parola',
    chosenHint: 'En az 10 karakter.',
    reveal: 'Parolayı göster',
  },
  signIn: {
    title: 'Personel girişi',
    lead: 'Hesaplar stüdyo yöneticisinin davetiyle açılır.',
    submit: 'Giriş yap',
    wrong: 'E-posta veya parola yanlış.',
    wrongBody: 'İkisini de kontrol edip yeniden deneyin.',
    forgot: 'Parolamı unuttum',
  },
  forgot: {
    title: 'Parolanızı yenileyin',
    lead: 'İş adresinize bir yenileme bağlantısı göndeririz.',
    submit: 'Yenileme bağlantısı gönder',
    sent: 'Gelen kutunuza bakın.',
    sentBody: '{email} adresiyle açılmış bir {studio} hesabı varsa yenileme bağlantısı yolda. Bağlantı 1 saat geçerlidir.',
    body: 'Bir stüdyo yöneticisinden yeni davet bağlantısı isteyin. Bağlantı, Yönetim sayfasının personel bölümünde oluşturulur.',
    then: 'Bağlantıyı açıp yeni bir parola seçin. Ziyaretleriniz ve saatleriniz olduğu gibi kalır.',
    back: 'Girişe dön',
  },
  setup: {
    title: 'Stüdyoyu kurun',
    lead: 'İlk yöneticiyi oluşturun. Ekibin geri kalanını sonra davet edebilirsiniz.',
    submit: 'Yöneticiyi oluştur',
    done: 'İlk yönetici zaten var, bu yüzden bu sayfa kapalı.',
    toSignIn: 'Girişe git',
  },
  invite: {
    title: 'Parolanızı seçin',
    lead: 'Stüdyo hesabınız bu parolayla açılır.',
    submit: 'Parolayı kaydet ve giriş yap',
    bad: 'Bu bağlantı çalışmıyor.',
    badBody: 'Süresi dolmuş veya daha önce kullanılmış olabilir. Bir stüdyo yöneticisinden yenisini isteyin.',
  },
};

export const accessWords: Record<Lang, AccessWords> = { en, tr };
