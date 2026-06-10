const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

if (!admin.apps.length) {
  // Try server/ folder (where index.js runs from)
  const keyFilePath = path.join(process.cwd(), 'serviceAccountKey.json');
  console.log('[Firebase] Looking for key file at:', keyFilePath);
  console.log('[Firebase] File exists:', fs.existsSync(keyFilePath));

  if (fs.existsSync(keyFilePath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(keyFilePath, 'utf8'));
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    console.log('[Firebase] Initialized using serviceAccountKey.json');
  } else {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
    console.log('[Firebase] Initialized using .env variables');
  }
}

const db = admin.firestore();

module.exports = { admin, db };
