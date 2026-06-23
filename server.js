const express = require('express');
const cron = require('node-cron');
const admin = require('firebase-admin');
require('dotenv').config();

const app = express();
app.use(express.json());

// Inizializzazione Firebase Admin per le Notifiche Push
const serviceAccount = require("./firebase-service-account.json");
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// Finto Database in memoria per il momento (poi useremo MongoDB/Firebase)
let sorpreseSalvate = [];

// 1. ENDPOINT PER L'APP: Ritorna la lista delle sorprese con le immagini
app.get('/api/sorprese', (req, res) => {
  res.json(sorpreseSalvate);
});

// 2. FUNZIONE DI CONTROLLO (Scraper o API Check)
async function controllaNuoveSorprese() {
  console.log("Controllo nuove sorprese in corso...");
  try {
    // Qui andrà la logica per prelevare i dati (es. Axios verso la sorgente)
    // Esempio di dati recuperati:
    const sorpreseSorgente = [
      { id: "1", nome: "Sorpresa Alpha", immagine: "https://example.com/img1.jpg" },
      { id: "2", nome: "Sorpresa Beta", immagine: "https://example.com/img2.jpg" }
    ];

    let nuoveTrovate = false;

    sorpreseSorgente.forEach(sorpresa => {
      const esiste = sorpreseSalvate.some(s => s.id === sorpresa.id);
      if (!esiste) {
        sorpreseSalvate.push(sorpresa);
        nuoveTrovate = true;
        
        // Invia la notifica push per ogni nuova sorpresa
        inviaNotificaPush(sorpresa.nome);
      }
    });

    if (!nuoveTrovate) console.log("Nessuna nuova sorpresa rilevata.");
  } catch (error) {
    console.error("Errore nel controllo delle sorprese:", error);
  }
}

// 3. FUNZIONE INVIO NOTIFICA PUSH via Firebase
function inviaNotificaPush(nomeSorpresa) {
  const message = {
    notification: {
      title: '🚨 Nuova Sorpresa Rilevata!',
      body: `È uscita la sorpresa: ${nomeSorpresa}. Apri l'app per vederla!`
    },
    topic: 'nuove-sorprese' // L'app si iscriverà a questo topic
  };

  admin.messaging().send(message)
    .then((response) => {
      console.log('Notifica inviata con successo:', response);
    })
    .catch((error) => {
      console.log('Errore nell\'invio della notifica:', error);
    });
}

// CRON JOB: Controlla ogni ora (0 * * * *)
cron.schedule('0 * * * *', () => {
  controllaNuoveSorprese();
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server in esecuzione sulla porta ${PORT}`);
  // Esegui un primo controllo all'avvio
  controllaNuoveSorprese();
});