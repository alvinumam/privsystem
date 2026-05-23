const { initializeApp, getApps } = require('firebase/app')
const { getFirestore, doc, getDoc, setDoc, updateDoc } = require('firebase/firestore')

const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN,
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.FIREBASE_APP_ID
}

function getDB() {
  if (!getApps().length) initializeApp(firebaseConfig)
  return getFirestore()
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })

  const { token, phone, name, faceUrl, publicId } = req.body

  if (!token || !phone || !name || !faceUrl) {
    return res.status(400).json({ ok: false, error: 'Data tidak lengkap' })
  }

  try {
    const db = getDB()

    // Validasi token
    const tokenRef = doc(db, 'privsystem_tokens', token)
    const tokenSnap = await getDoc(tokenRef)

    if (!tokenSnap.exists()) {
      return res.status(403).json({ ok: false, error: 'Token tidak valid' })
    }

    const tokenData = tokenSnap.data()

    if (tokenData.used) {
      return res.status(403).json({ ok: false, error: 'Token sudah digunakan' })
    }

    if (tokenData.phone !== phone) {
      return res.status(403).json({ ok: false, error: 'Nomor tidak cocok' })
    }

    if (Date.now() > tokenData.expiresAt) {
      return res.status(403).json({ ok: false, error: 'Token sudah kadaluarsa' })
    }

    // Simpan data user
    const userRef = doc(db, 'privsystem_users', phone)
    await setDoc(userRef, {
      phone,
      name,
      faceUrl,
      publicId,
      groupJid: tokenData.groupJid,
      registeredAt: Date.now(),
      protected: true
    })

    // Tandai token sebagai terpakai
    await updateDoc(tokenRef, { used: true, usedAt: Date.now() })

    // Tandai di koleksi notif — bot akan polling ini
    const notifRef = doc(db, 'privsystem_notif', phone)
    await setDoc(notifRef, {
      phone,
      name,
      groupJid: tokenData.groupJid,
      done: false,
      createdAt: Date.now()
    })

    return res.json({ ok: true })

  } catch (e) {
    console.error(e)
    return res.status(500).json({ ok: false, error: 'Server error' })
  }
}
