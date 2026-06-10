import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { isDnscEmail } from './validation';

export type UserRole = 'borrower' | 'librarian' | 'admin';

export type BorrowerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName?: string;
  membershipId?: string;
  joinDate?: string;
  status?: BorrowerStatus;
  verified?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  approvedAt?: unknown;
  approvalNote?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  login: (email: string, password: string, role: UserRole) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (role: UserRole) => Promise<boolean>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'user';

function cleanData<T extends object>(data: T) {
  return Object.fromEntries(Object.entries(data).filter(([_, v]) => v !== undefined)) as T;
}

async function getUserProfile(uid: string) {
  try {
    const snapshot = await getDoc(doc(db, 'users', uid));
    if (!snapshot.exists()) return null;
    return snapshot.data() as UserProfile;
  } catch (error) {
    console.error('Firestore getUserProfile error:', error);
    return null;
  }
}

async function saveUserProfile(profile: UserProfile) {
  try {
    await setDoc(doc(db, 'users', profile.uid), cleanData(profile), { merge: true });
  } catch (error) {
    console.error('Firestore saveUserProfile error:', error);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = localStorage.getItem(STORAGE_KEY);

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      try {
        setFirebaseUser(currentUser);

        if (!currentUser) {
          setUser(null);
          localStorage.removeItem(STORAGE_KEY);
          setLoading(false);
          return;
        }

        let profile: UserProfile | null = null;

        try {
          profile = await getUserProfile(currentUser.uid);
        } catch (error) {
          console.error('Profile fetch failed:', error);
        }

        if (profile && profile.role) {
          if (profile.role === 'borrower' && profile.status !== 'approved' && !profile.verified) {
            setUser(null);
            localStorage.removeItem(STORAGE_KEY);
            await signOut(auth);
            return;
          }

          setUser(profile);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
        } else {
          const fallbackProfile: UserProfile = {
            uid: currentUser.uid,
            email: currentUser.email ?? '',
            role: 'borrower',
            displayName: currentUser.displayName || currentUser.email?.split('@')[0] || '',
            membershipId: currentUser.uid.slice(0, 8).toUpperCase(),
            joinDate: new Date().toISOString().slice(0, 10),
            status: isDnscEmail(currentUser.email ?? '') ? 'approved' : 'pending',
            verified: isDnscEmail(currentUser.email ?? ''),
            verifiedAt: isDnscEmail(currentUser.email ?? '') ? new Date().toISOString() : undefined,
          };

          const safeProfile = cleanData(fallbackProfile);

          setUser(safeProfile);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(safeProfile));

          await saveUserProfile(safeProfile);
        }
      } catch (error) {
        console.error('Auth state error:', error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const login = async (email: string, password: string, role: UserRole): Promise<{ success: boolean; error?: string }> => {
    setLoading(true);

    try {
      if (role === 'borrower' && !isDnscEmail(email)) {
        console.log('Login rejected: Invalid DNSC email for borrower');
        return { success: false, error: 'Invalid email domain. Borrowers must use a valid DNSC email address.' };
      }

      console.log(`Attempting login for ${role}: ${email}`);
      const credentials = await signInWithEmailAndPassword(auth, email.trim(), password.trim());
      console.log('Firebase Auth success, UID:', credentials.user.uid);

      const profile = await getUserProfile(credentials.user.uid);
      console.log('Firestore profile:', profile);

      if (!profile) {
        console.log('Login failed: No Firestore profile found for this user');
        await signOut(auth);
        return { success: false, error: 'User profile not found. Please contact the administrator.' };
      }

      if (profile.role !== role) {
        console.log(`Login failed: Role mismatch. Expected ${role}, found ${profile.role}`);
        await signOut(auth);
        return { success: false, error: `Role mismatch. This account is registered as a ${profile.role}, not a ${role}.` };
      }

      if (role === 'borrower' && profile.status !== 'approved' && !profile.verified) {
        console.log('Login failed: Borrower not approved/verified');
        await signOut(auth);
        return { success: false, error: 'Your account is pending approval. Please wait for verification.' };
      }

      setUser(profile);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      console.log('Login successful for', role);

      return { success: true };
    } catch (error) {
      const authError = error as { code?: string; message?: string };
      console.error('Login error:', authError.code, authError.message);
      
      // Provide specific error messages based on Firebase error codes
      if (authError.code === 'auth/invalid-credential' || authError.code === 'auth/wrong-password' || authError.code === 'auth/user-not-found') {
        return { success: false, error: 'Invalid email or password. Please check your credentials and try again.' };
      } else if (authError.code === 'auth/invalid-email') {
        return { success: false, error: 'Invalid email format.' };
      } else if (authError.code === 'auth/user-disabled') {
        return { success: false, error: 'This account has been disabled. Contact the administrator.' };
      } else if (authError.code === 'auth/too-many-requests') {
        return { success: false, error: 'Too many failed attempts. Please try again later.' };
      } else if (authError.code?.includes('network')) {
        return { success: false, error: 'Network error. Please check your internet connection.' };
      }
      
      return { success: false, error: authError.message || 'Login failed. Please try again.' };
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async (role: UserRole): Promise<boolean> => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const credentials = await signInWithPopup(auth, provider);
      const email = credentials.user.email ?? '';

      if (role === 'borrower' && !isDnscEmail(email)) {
        await signOut(auth);
        return false;
      }

      let profile = await getUserProfile(credentials.user.uid);

      if (!profile) {
        if (role === 'borrower') {
          const newProfile: UserProfile = {
            uid: credentials.user.uid,
            email,
            role: 'borrower',
            displayName: credentials.user.displayName || email.split('@')[0],
            membershipId: credentials.user.uid.slice(0, 8).toUpperCase(),
            joinDate: new Date().toISOString().slice(0, 10),
            status: 'approved',
            verified: true,
            verifiedAt: new Date().toISOString(),
          };
          await saveUserProfile(newProfile);
          profile = newProfile;
        } else {
          await signOut(auth);
          return false;
        }
      }

      if (profile.role !== role) {
        await signOut(auth);
        return false;
      }

      if (role === 'borrower' && profile.status !== 'approved' && !profile.verified) {
        await signOut(auth);
        return false;
      }

      setUser(profile);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      return true;
    } catch (error: unknown) {
      const fe = error as { code?: string };
      if (fe?.code === 'auth/popup-closed-by-user' || fe?.code === 'auth/cancelled-popup-request') {
        return false;
      }
      console.error('Google login error:', error);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      setUser(null);
      localStorage.removeItem(STORAGE_KEY);
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const value = useMemo(
    () => ({
      user,
      firebaseUser,
      login,
      loginWithGoogle,
      logout,
      isAuthenticated: !!user,
      loading,
    }),
    [user, firebaseUser, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
