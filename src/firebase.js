import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyC52tM8H_c2VzeTslOLSgkV1u5tBdpGtik",
  authDomain: "buddyssocial-e5b03.firebaseapp.com",
  projectId: "buddyssocial-e5b03",
  storageBucket: "buddyssocial-e5b03.firebasestorage.app",
  messagingSenderId: "720365098868",
  appId: "1:720365098868:web:21316bac42dab5417b7e21",
  measurementId: "G-VH304TFRK9"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);