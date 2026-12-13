// Firebase project used for Google sign-in and stats sync.
// These values are public by design (they identify the project, they grant nothing on their own):
// what protects the data is Firestore's security rules (firestore.rules) and Google sign-in.
// Leave them empty and the app works exactly as before, with stats on this device only.
export const CLOUD = {
  apiKey: 'AIzaSyBWj-mOY0DGFtriezuuVsv5PwPPwUbC5co',    // Firebase console > Project settings > General > Web API key
  projectId: 'dartduel-ef623',   // e.g. dartduel-1234
  clientId: '505997020042-ljr3qk3rqitiva9jo4ljoc0np4b0kkfu.apps.googleusercontent.com',  // Google OAuth "Web client" ID (….apps.googleusercontent.com)
};
