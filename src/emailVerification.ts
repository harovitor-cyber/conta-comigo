import { sendEmailVerification, type User } from 'firebase/auth'
import { doc, getDocFromServer } from 'firebase/firestore'
import { auth, db } from './lib/firebase'

export async function requestVerification(user: User) {
  if (!auth || auth.currentUser?.uid !== user.uid) return 'Sua sessão mudou. Entre novamente.'
  auth.languageCode = 'pt-BR'
  try {
    await sendEmailVerification(user)
    return ''
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/too-many-requests') {
      return 'Muitas tentativas. Aguarde um pouco antes de pedir outro link.'
    }
    return 'Sua conta já foi criada, mas o envio falhou. Confira a conexão e solicite outro link.'
  }
}

export async function refreshVerification(user: User) {
  await user.reload()
  if (!user.emailVerified) return false
  // Atualiza também a confirmação que as regras do Firestore recebem.
  const token = await user.getIdTokenResult(true)
  return token.claims.email_verified === true
}

export async function canOpenAccount(user: User) {
  if (!db) throw new Error('Firestore indisponível')
  if (user.emailVerified) {
    const token = await user.getIdTokenResult()
    return token.claims.email_verified === true || refreshVerification(user)
  }
  const legacy = await getDocFromServer(doc(db, 'legacyAccess', user.uid))
  return legacy.data()?.enabled === true || refreshVerification(user)
}
