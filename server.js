const express = require('express');
const cron = require('node-cron');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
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
let sorpreseSalvate = [];

// ==========================================
// 3. ENDPOINT API (Per l'applicazione mobile)
// ==========================================

// Rotta di test per verificare lo stato del server dal browser
app.get('/', (req, res) => {
  res.send('Server P1000 Tracker attivo e funzionante! 🚀');
});

// Endpoint che l'app chiamerà per scaricare la lista delle sorprese con le immagini
app.get('/api/sorprese', (req, res) => {
  res.json(sorpreseSalvate);
});

// ==========================================
// 4. LOGICA DI SCRAPING E NOTIFICHE PUSH
// ==========================================

async function controllaNuoveSorprese() {
  console.log(`[${new Date().toISOString()}] Controllo nuove sorprese reali in corso...`);
  
  try {
    // Scarichiamo l'HTML della pagina di riferimento delle sorprese
    const urlSorgente = 'https://www.mcdonalds.it/famiglia/happy-meal'; 
    const { data } = await axios.get(urlSorgente, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    const $ = cheerio.load(data);
    const sorpreseSorgente = [];

    // Estrazione dei dati tramite selettori CSS (struttura di esempio da tarare sul sito definitivo)
    $('.product-card').each((index, element) => {
      const id = $(element).attr('data-id') || `sorpresa-${index}`;
      const nome = $(element).find('.title').text().trim();
      const immagine = $(element).find('img').attr('src');

      if (nome && immagine) {
        sorpreseSorgente.push({ id, nome, immagine });
      }
    });

    let nuoveTrovate = false;

    sorpreseSorgente.forEach(sorpresa => {
      // Controlla se la sorpresa è già registrata in memoria
      const esiste = sorpreseSalvate.some(s => s.id === sorpresa.id);
      
      if (!esiste) {
        sorpresasAlvate.push(sorpresa);
        nuoveTrovate = true;
        console.log(`✨ RILEVATA NUOVA SORPRESA: ${sorpresa.nome}`);
        
        // Invia la notifica push via Firebase
        inviaNotificaPush(sorpresa.nome);
      }
    });

    if (!nuoveTrovate) {
      console.log("Nessun aggiornamento. Le sorprese corrispondono all'ultimo controllo.");
    }

  } catch (error) {
    console.error("Errore durante lo scraping delle sorprese:", error.message);
  }
}

function inviaNotificaPush(nomeSorpresa) {
  if (!admin.apps.length) {
    console.error("Impossibile inviare la notifica: Firebase non inizializzato.");
    return;
  }

  const message = {
    notification: {
      title: '🚨 Nuova Sorpresa P1000!',
      body: `È uscita una nuova sorpresa: ${nomeSorpresa}. Apri l'app per vederla!`
    },
    topic: 'nuove-sorprese' // Canale a cui si iscriverà l'applicazione Android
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
// 5. TIMER AUTOMATICO (Ogni ora)
// ==========================================
cron.schedule('0 * * * *', () => {
  controllaNuoveSorprese();
});

// ==========================================
// 6. AVVIO DEL SERVER
// ==========================================
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => {
  console.log(`Server in esecuzione sulla porta ${PORT}`);
  
  // Esegue un controllo immediato all'avvio prima di aspettare il timer del cron-job
  controllaNuoveSorprese();
});