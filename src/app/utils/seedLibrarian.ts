import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

const LIBRARIAN_EMAIL = 'librarian@library.com';
const LIBRARIAN_PASSWORD = 'LibraryAdmin123!';

export async function seedLibrarianAccount(): Promise<{ success: boolean; message: string }> {
  try {
    // Check if librarian profile exists in Firestore
    const usersSnapshot = await getDoc(doc(db, 'users', 'librarian_check'));
    
    // Try to sign in first (account exists in Auth)
    let uid: string;
    try {
      const credentials = await signInWithEmailAndPassword(auth, LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD);
      uid = credentials.user.uid;
      console.log('Librarian account exists in Auth, UID:', uid);
    } catch (signInError) {
      // Account doesn't exist, create it
      console.log('Creating new librarian account...');
      try {
        const newCredentials = await createUserWithEmailAndPassword(auth, LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD);
        uid = newCredentials.user.uid;
        console.log('Created librarian account, UID:', uid);
      } catch (createError) {
        const error = createError as { code?: string; message?: string };
        if (error.code === 'auth/email-already-in-use') {
          return {
            success: false,
            message: 'Email exists but password is different. Use the correct password or reset it in Firebase Console.'
          };
        }
        return {
          success: false,
          message: `Failed to create account: ${error.message || 'Unknown error'}`
        };
      }
    }

    // Check if Firestore profile exists
    const profileDoc = await getDoc(doc(db, 'users', uid));
    
    if (!profileDoc.exists()) {
      // Create Firestore profile
      const profile = {
        uid,
        email: LIBRARIAN_EMAIL,
        role: 'librarian',
        displayName: 'Librarian',
        membershipId: uid.slice(0, 8).toUpperCase(),
        joinDate: new Date().toISOString().slice(0, 10),
        status: 'approved',
        verified: true,
        verifiedAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'users', uid), profile);
      console.log('Created Firestore profile for librarian');
    } else {
      const existing = profileDoc.data();
      if (existing.role !== 'librarian') {
        // Fix role if wrong
        await setDoc(doc(db, 'users', uid), { role: 'librarian' }, { merge: true });
        console.log('Fixed librarian role in Firestore');
      } else {
        console.log('Librarian Firestore profile exists');
      }
    }

    return {
      success: true,
      message: `Librarian account ready. Email: ${LIBRARIAN_EMAIL}, Password: ${LIBRARIAN_PASSWORD}`
    };
  } catch (error) {
    console.error('Seed error:', error);
    return {
      success: false,
      message: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}
