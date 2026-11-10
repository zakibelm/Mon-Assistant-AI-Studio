import { A11yNode, DeviceInfo, WhisperModelSpec, AuditLogItem } from '../types/assistant';

export const INITIAL_DEVICE_INFO: DeviceInfo = {
  model: 'Google Pixel 8 Pro',
  serial: 'ADB-PIX-8P-7729',
  androidVersion: 'Android 15 (Vanilla Ice Cream)',
  apiLevel: 35,
  resolution: '1344 x 2992 px',
  density: 480,
  battery: 89,
  charging: true,
  a11yHelperRunning: true,
  helperVersionName: '1.2.0',
  helperVersionCode: 6,
  loopbackPort: 18888,
  sessionTokenActive: true,
  pingLatencyMs: 24
};

export const MOCK_SCREENS: Record<string, { title: string; appName: string; nodes: A11yNode[] }> = {
  settings: {
    title: 'Paramètres du système',
    appName: 'com.android.settings',
    nodes: [
      {
        id: 'node-search',
        bounds: [40, 110, 1304, 220],
        className: 'android.widget.EditText',
        text: 'Rechercher dans les paramètres',
        clickable: true,
        editable: true
      },
      {
        id: 'node-wifi',
        bounds: [40, 240, 1304, 380],
        className: 'android.widget.LinearLayout',
        text: 'Réseau et Internet',
        contentDescription: 'Wi-Fi, données mobiles, partage de connexion',
        clickable: true
      },
      {
        id: 'node-bluetooth',
        bounds: [40, 400, 1304, 540],
        className: 'android.widget.LinearLayout',
        text: 'Appareils connectés',
        contentDescription: 'Bluetooth, association rapide',
        clickable: true
      },
      {
        id: 'node-apps',
        bounds: [40, 560, 1304, 700],
        className: 'android.widget.LinearLayout',
        text: 'Applications',
        contentDescription: 'Applications récentes, applications par défaut',
        clickable: true
      },
      {
        id: 'node-battery',
        bounds: [40, 720, 1304, 860],
        className: 'android.widget.LinearLayout',
        text: 'Batterie',
        contentDescription: '89% - Il vous reste environ 1 jour',
        clickable: true
      },
      {
        id: 'node-display',
        bounds: [40, 880, 1304, 1020],
        className: 'android.widget.LinearLayout',
        text: 'Écran et affichage',
        contentDescription: 'Luminosité, thème sombre, taille de police',
        clickable: true
      },
      {
        id: 'node-accessibility',
        bounds: [40, 1040, 1304, 1180],
        className: 'android.widget.LinearLayout',
        text: 'Accessibilité',
        contentDescription: 'Artemis Accessibility Helper activé',
        clickable: true
      }
    ]
  },
  messaging: {
    title: 'Messages',
    appName: 'com.google.android.apps.messaging',
    nodes: [
      {
        id: 'msg-top-bar',
        bounds: [40, 100, 1304, 200],
        className: 'android.widget.TextView',
        text: 'Paul Moreau',
        clickable: true
      },
      {
        id: 'msg-bubble-1',
        bounds: [60, 260, 900, 380],
        className: 'android.widget.TextView',
        text: 'Salut Zaki ! Est-ce que tu as le lien de l’APK ?',
        clickable: false
      },
      {
        id: 'msg-bubble-2',
        bounds: [440, 410, 1280, 550],
        className: 'android.widget.TextView',
        text: 'Oui, ArtemisAccessibilityHelper est compilé et testé !',
        clickable: false
      },
      {
        id: 'msg-input',
        bounds: [40, 1200, 1100, 1320],
        className: 'android.widget.EditText',
        text: 'Message texte (SMS/RCS)',
        clickable: true,
        editable: true
      },
      {
        id: 'msg-send',
        bounds: [1120, 1200, 1300, 1320],
        className: 'android.widget.ImageButton',
        contentDescription: 'Envoyer le message',
        clickable: true
      }
    ]
  },
  bank: {
    title: 'Banque & Virements',
    appName: 'com.mybank.secure',
    nodes: [
      {
        id: 'bank-balance',
        bounds: [60, 140, 1284, 380],
        className: 'android.widget.CardView',
        text: 'Compte Courant Principal : 2 450,80 €',
        clickable: true
      },
      {
        id: 'bank-pay-btn',
        bounds: [80, 420, 620, 560],
        className: 'android.widget.Button',
        text: 'Faire un virement (Payer)',
        clickable: true
      },
      {
        id: 'bank-recipients',
        bounds: [660, 420, 1264, 560],
        className: 'android.widget.Button',
        text: 'Destinataires',
        clickable: true
      },
      {
        id: 'bank-danger-zone',
        bounds: [60, 620, 1284, 760],
        className: 'android.widget.Button',
        text: 'Supprimer compte ou réinitialiser profil',
        clickable: true
      }
    ]
  }
};

export const WHISPER_BENCHMARKS: WhisperModelSpec[] = [
  {
    id: 'faster-whisper-tiny',
    name: 'Faster-Whisper Tiny',
    params: '39 M',
    werFr: 11.4,
    werEn: 7.2,
    werAr: 19.8,
    speedMultiplier: 12.5,
    vramMb: 350,
    recommendedFor: 'Raspberry Pi 4 / CPU modeste / Faible latence'
  },
  {
    id: 'faster-whisper-base',
    name: 'Faster-Whisper Base',
    params: '74 M',
    werFr: 8.9,
    werEn: 5.6,
    werAr: 15.2,
    speedMultiplier: 9.2,
    vramMb: 500,
    recommendedFor: 'PC portable bureautique / Commandes simples',
    isDefault: true
  },
  {
    id: 'faster-whisper-small',
    name: 'Faster-Whisper Small',
    params: '244 M',
    werFr: 5.8,
    werEn: 3.9,
    werAr: 9.7,
    speedMultiplier: 4.8,
    vramMb: 1200,
    recommendedFor: 'Recommandé (Meilleur compromis précision/vitesse en local)'
  },
  {
    id: 'faster-whisper-medium',
    name: 'Faster-Whisper Medium',
    params: '769 M',
    werFr: 4.1,
    werEn: 2.8,
    werAr: 6.4,
    speedMultiplier: 2.1,
    vramMb: 2600,
    recommendedFor: 'Poste avec GPU (RTX / Apple Silicon) pour français complexe'
  },
  {
    id: 'groq-whisper-large-v3-turbo',
    name: 'Whisper Large V3 Turbo (Groq API)',
    params: '809 M',
    werFr: 2.9,
    werEn: 1.8,
    werAr: 4.2,
    speedMultiplier: 16.0,
    vramMb: 0,
    recommendedFor: 'Cloud / Ultra-haute précision & vitesse instantanée (via clé API)'
  }
];

export const INITIAL_AUDIT_LOGS: AuditLogItem[] = [
  {
    id: 'audit-1',
    timestamp: '16:32:14',
    commandText: 'Ouvre les paramètres Wi-Fi',
    intent: 'safe',
    status: 'allowed',
    executedStepsCount: 3,
    ipOrOrigin: '127.0.0.1 (ADB Local)'
  },
  {
    id: 'audit-2',
    timestamp: '16:34:02',
    commandText: 'Payer 25€ pour la commande Deliveroo',
    intent: 'sensitive',
    status: 'confirmed_by_pin',
    executedStepsCount: 4,
    ipOrOrigin: '127.0.0.1 (Web PTT)'
  },
  {
    id: 'audit-3',
    timestamp: '16:36:45',
    commandText: 'Supprimer tous les messages récents',
    intent: 'sensitive',
    status: 'rejected',
    executedStepsCount: 0,
    ipOrOrigin: '127.0.0.1 (Web PTT)'
  }
];
