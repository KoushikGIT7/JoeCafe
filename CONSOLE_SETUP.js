/**
 * COPY THIS ENTIRE SCRIPT AND PASTE INTO BROWSER CONSOLE
 * Make sure you're on your JOE app page (localhost or deployed)
 * 
 * This will create all 3 staff users in Firebase Authentication and Firestore
 */

(async function() {
  console.log('🚀 Starting user creation...');
  
  try {
    // Import Firebase modules from your app
    const { auth, db } = await import('./firebase.js');
    const { createUserWithEmailAndPassword } = await import('firebase/auth');
    const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
    
    const users = [
      { email: 'admin@joe.com', password: 'admin123', name: 'JOE Admin', role: 'admin' },
      { email: 'cashier@joe.com', password: 'cashier123', name: 'Cashier Node', role: 'cashier' },
      { email: 'server@joe.com', password: 'server123', name: 'Server Node', role: 'server' }
    ];
    
    for (const userData of users) {
      try {
        // Create user in Firebase Authentication
        const userCredential = await createUserWithEmailAndPassword(auth, userData.email, userData.password);
        console.log(`✅ Created auth user: ${userData.email}`);
        
        // Create user profile in Firestore
        await setDoc(doc(db, 'users', userCredential.user.uid), {
          uid: userCredential.user.uid,
          email: userData.email,
          name: userData.name,
          role: userData.role,
          active: true,
          createdAt: serverTimestamp(),
          lastActive: serverTimestamp()
        });
        
        console.log(`✅ Created Firestore profile for ${userData.email} (role: ${userData.role})`);
      } catch (error) {
        if (error.code === 'auth/email-already-in-use') {
          console.log(`⚠️ User ${userData.email} already exists in Authentication`);
          // Still try to update/create Firestore profile
          // We need the UID though - can't get it without signing in
          console.log(`💡 Sign in as ${userData.email} once to create/update Firestore profile`);
        } else {
          console.error(`❌ Failed to create ${userData.email}:`, error.message);
        }
      }
    }
    
    console.log('✅ Setup complete!');
    console.log('You can now login with:');
    console.log('  📧 admin@joe.com / 🔑 admin123');
    console.log('  📧 cashier@joe.com / 🔑 cashier123');
    console.log('  📧 server@joe.com / 🔑 server123');
    
  } catch (error) {
    console.error('❌ Setup failed:', error);
    console.log('💡 Make sure you\'re on the app page and Firebase is initialized');
  }
})();
