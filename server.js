const express = require('express');
const cron = require('node-cron');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());

// ==========================================
// 1. INIZIALIZZAZIONE FIREBASE DINAMICA
// ==========================================
let serviceAccount;

if (process.env.FIREBASE_KEY) {
  // Se siamo su Render, legge la variabile d'ambiente
  try {
    serviceAccount = JSON.parse(process.env.FIREBASE_KEY);
  } catch (err) {
    console.error("Errore nel fare il parsing di FIREBASE_KEY:", err);
  }
} else {
  // Se siamo in locale sul tuo PC, legge il file JSON
  const localKeyPath = path.join(__dirname, 'firebase-service-account.json');
  if (fs.existsSync(localKeyPath)) {
    serviceAccount = require(localKeyPath);
  } else {
    console.error("ERRORE: Chiave Firebase non trovata né in locale né nelle variabili d'ambiente!");
  }
}

if (serviceAccount) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    console.log("🔥 Firebase Admin inizializzato correttamente!");
  } catch (error) {
    console.error("Errore durante admin.initializeApp:", error);
  }
}

// ==========================================
// 2. DATABASE TEMPORANEO (In memoria)
// ==========================================
// Qui salviamo le sorprese già rilevate per non mandare doppioni
let sorpreseSalvate = [];

// ==========================================
// 3. ENDPOINT API (Per l'applicazione mobile)
// ==========================================

// Rotta di test per vedere se il server risponde nel browser
app.get('/', (req, res) => {
  res.send('Server P1000 Tracker attivo e funzionante! 🚀');
});

// Endpoint che l'app chiamerà per avere la lista aggiornata delle sorprese
app.get('/api/sorprese', (req, res) => {
  res.json(sorpreseSalvate);
});

// ==========================================
// 4. LOGICA DI CONTROLLO E NOTIFICHE
// ==========================================

// Funzione principale che fa il check delle nuove sorprese
async function controllaNuoveSorprese() {
  console.log(`[${new Date().toISOString()}] Controllo nuove sorprese in corso...`);
  
  try {
    // 💡 NOTA: Questo è un esempio di dati simulati.
    // Successivamente inseriremo qui lo scraper reale o la chiamata API alla sorgente.
    const sorpreseSorgente = [
      { id: "1", nome: "Sorpresa Esempio Alpha", immagine: "https://via.placeholder.com/150" },
      { id: "2", nome: "Sorpresa Esempio Beta", immagine: "https://via.placeholder.com/150" }
    ];

    let nuoveTrovate = false;

    sorpreseSorgente.forEach(sorpresa => {
      // Controlla se la sorpresa è già presente nel nostro elenco
      const esiste = sorpreseSalvate.some(s => s.id === sorpresa.id);
      
      if (!esiste) {
        sorpreseSalvate.push(sorpresa);
        nuoveTrovate = true;
        console.log(`✨ Rilevata nuova sorpresa: ${sorpresa.nome}`);
        
        // Invia la notifica push sul telefono
        inviaNotificaPush(sorpresa.nome);
      }
    });

    if (!nuoveTrovate) {
      console.log("Nessuna nuova sorpresa rilevata.");
    }
  } catch (error) {
    console.error("Errore durante il controllo delle sorprese:", error);
  }
}

// Funzione per sparare la notifica push tramite Firebase
function inviaNotificaPush(nomeSorpresa) {
  if (!admin.apps.length) {
    console.error("Impossibile inviare la notifica: Firebase non è inizializzato.");
    return;
  }

  const message = {
    notification: {
      title: '🚨 Nuova Sorpresa P1000!',
      body: `È uscita una nuova sorpresa: ${nomeSorpresa}. Apri l'app per vederla!`
    },
    topic: 'nuove-sorprese' // L'app si iscriverà a questo canale per riceverle
  };

  admin.messaging().send(message)
    .then((response) => {
      console.log('Notifica push inviata con successo:', response);
    })
    .catch((error) => {
      console.error('Errore nell\'invio della notifica push:', error);
    });
}

// ==========================================
// 5. TIMER AUTOMATICO (Cron Job)
// ==========================================
// Controlla la sorgente automaticamente ogni ora (al minuto 0)
cron.schedule('0 * * * *', () => {
  controllaNuoveSorprese();
});

// ==========================================
// 6. AVVIO DEL SERVER
// ==========================================
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => {
  console.log(`Server in esecuzione sulla porta ${PORT}`);
  
  // Esegui un primo controllo di riscaldamento all'avvio del server
  controllaNuoveSorprese();
});