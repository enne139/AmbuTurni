# CLAUDE.md — Guida per le chiamate IA

> Questo è il rewrite completo in Flutter dell'app originale React Native / Expo.
> Il rewrite è stato integrato su `main` (2026-07-01). Il backend in
> `backend/` (Go, dal 2026-07-14) espone risorse condivise tra installazioni/
> associazioni diverse (ospedali, fogli turni, catalogo materiali, mezzi,
> link al repository di formazione, comunicati PDF, account "utente-app",
> materiali usati condivisi) con una pagina admin di gestione — non è un
> backend di sincronizzazione dei dati dell'app (turni, persone,
> assistenze... restano locali sul device, vedi Decisioni tecniche).
>
> **Dal 2026-12-08 è in corso una riscrittura in React** in `react/`: la web
> app installabile (PWA) prende il posto di Flutter, anche su Android (niente
> APK Capacitor). Nell'immagine Docker React è alla radice dal 2026-12-10, la
> versione Flutter resta per un po' su `/v1/`, e `/v2/` (dove stava React)
> rimanda alla radice. L'APK resta Flutter. Vedi la sezione "Riscrittura
> React (`react/`)".

---

## ⚠️ REGOLE OPERATIVE

1. **Branch:** i commit vanno su `main` (direttamente, oppure via branch di
   feature/fix mergiati e poi cancellati).
2. **Aggiorna sempre questo file:** ogni volta che cambi struttura, aggiungi una funzionalità
   o prendi una decisione tecnica, aggiorna `CLAUDE.md` nello **stesso commit**.
3. **Commenta il codice in italiano:** ogni funzione/widget non banale deve avere un commento
   che spiega *perché* (non il *come*: quello è già leggibile dal codice).
   I commenti vanno aggiunti **nella stessa sessione** in cui scrivi il codice.
4. **Fai il commit dopo ogni modifica:** ogni feature, fix o refactor va salvato in un commit
   subito, con messaggio in stile Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`)
   e testo in italiano. Non accumulare più modifiche in un unico commit generico.
   **Prima di committare codice, chiedi all'utente di verificare che l'app funzioni**
   (test manuale su device/desktop) e aspetta la sua conferma. Eccezione: modifiche
   solo a documentazione/CI, che non richiedono test manuale.
5. **Verifica prima di chiudere:** `flutter analyze` deve uscire senza errori (`error`).
   Gli `info` warning minori sono accettabili.
6. **Esegui i test prima del commit:** oltre ad `analyze`, lancia `flutter test`
   (test unitari in `test/db/helpers_test.dart`) prima di ogni commit di codice —
   `analyze` non intercetta le regressioni logiche nel CRUD. Se aggiungi o modifichi
   funzioni in `helpers.dart`, aggiorna anche i test corrispondenti.
7. **Modifiche allo schema DB = bump di versione + migrazione:** ogni cambiamento a
   uno schema che un device potrebbe già aver aperto (anche solo durante il test di
   un branch) richiede un bump della versione DB con una vera migrazione in
   `_onUpgrade`, mai un edit in-place dello schema esistente (lezione v4→v5, vedi
   Decisioni tecniche). Le nuove tabelle vanno aggiunte anche a `_backupTables` in
   `backup.dart`; i backup JSON dei formati precedenti (inclusi quelli della
   vecchia app RN) devono restare importabili — le normalizzazioni vivono in
   `importBackup`.
8. **Testa su Android reale le modifiche a DB/piattaforma:** per modifiche che
   toccano il DB, plugin nativi o comportamenti di piattaforma, verifica su un
   telefono reale via adb — il bug del PRAGMA WAL era invisibile su Windows/desktop
   e si manifestava solo su Android reale.
9. **Processo di release:** bump della versione in `pubspec.yaml` (`X.Y.Z+N`,
   incrementando entrambe le parti; vale anche per la versione React, che
   la legge da lì), commit su `main`, poi tag `vX.Y.Z`: il push
   del tag fa pubblicare al workflow GitHub Actions l'APK come artifact e
   come Release GitHub, e pubblica anche l'immagine Docker della versione
   web (build-web.yml) su `ghcr.io` con un tag pari alla versione — il
   deploy sul server resta comunque manuale.
10. **Schema DB uguale nelle due versioni:** finché Flutter e React convivono,
   ogni cambiamento allo schema va fatto in tutte e due, con lo stesso numero
   di versione (`kVersioneDb` in Flutter, `VERSIONE_DB` + `MIGRAZIONI` in
   `react/src/db/schema.ts`, salvato in `PRAGMA user_version`). Sul web React
   copia il database lasciato da Flutter nello stesso browser (vedi "Import
   dalla versione Flutter web"), e i backup JSON passano da un'app all'altra. Per il codice in `react/` valgono le
   stesse regole: commenti in italiano, test (`npm test`), `npx tsc -b` e
   `npx oxlint` senza errori, prova manuale dell'utente prima del commit.

---

## Stack Flutter

| Ruolo | Libreria |
|---|---|
| Framework | Flutter stable (>= 3.27 richiesto per CardThemeData/withValues) |
| DB Android | `sqflite` (SQLite nativo) |
| DB Desktop | `sqflite_common_ffi` (SQLite via FFI, usato su Windows/Linux/macOS) |
| State management | `provider` (ChangeNotifier) |
| Date | `intl` (DateFormat) |
| ID | `uuid` v4 |
| File backup | `share_plus` (export) + `file_picker` (import) |
| HTTP (sync) | `http` |
| Preferenze | `shared_preferences` |
| Markdown nelle note | `flutter_markdown_plus` (fork mantenuto; l'ufficiale `flutter_markdown` è discontinued) |
| Lettura XLSX (Piano turni) | `excel` |
| Eventi calendario (Piano turni) | `add_2_calendar` (intent Android, nessun permesso; assente su desktop/web) |
| Compressione del .ics nell'indirizzo (Piano turni, web su telefono) | `archive` (zlib in Dart puro, gira anche sul web; era già nel lockfile come dipendenza di `excel`) |
| Mappa (Lista ospedali) | `flutter_map` + `latlong2`, tile OpenStreetMap, nessuna API key (funziona anche su Windows/web) |
| Geocoding indirizzi (Lista ospedali) | Nominatim (OpenStreetMap), nessuna API key, chiamato solo alla creazione/modifica di un ospedale |
| Apertura navigatore esterno (Lista ospedali) | `url_launcher`, link universale Google Maps |
| Apertura PDF (Archivio comunicati) | `open_filex` su Android (vero "Apri con" via FileProvider), `url_launcher` su desktop |
| Icona app | `flutter_launcher_icons` (dev dependency), genera Android+Windows+web da `assets/icon/` |
| Versione app a runtime | `package_info_plus` (legge X.Y.Z+N dalla piattaforma, mostrata in Impostazioni) |
| Disegno codici a barre/QR (Tessere) | `barcode_widget` (Dart puro: Code 128, EAN-13, EAN-8, QR, funziona ovunque) |
| Scansione codici (Tessere) | `mobile_scanner` (fotocamera): Android/iOS e web, **non** desktop — il pulsante Scansiona compare solo lì (`isMobile \|\| kIsWeb`). Richiede il permesso `CAMERA` nel manifest |
| Luminosità al massimo (Tessere, schermata di visualizzazione) | `screen_brightness` (alza la luminosità per far leggere il codice, la ripristina all'uscita; in try/catch perché non è supportata ovunque, es. web) |
| Localizzazione widget nativi | `flutter_localizations` (SDK), solo per `showDatePicker`: `locale` fisso `it`, il resto dell'app resta testo italiano hardcoded |
| Build | `flutter build apk` oppure workflow GitHub Actions |

Web (Chrome/Edge, `flutter run -d chrome` / `flutter build web`): DB via
`sqflite_common_ffi_web` (SQLite compilato in WASM, persistito in IndexedDB),
vedi "Piattaforma web" in Decisioni tecniche per i dettagli e i limiti.

---

## Struttura cartelle

```
lib/
├── main.dart                      entry: init DB + MultiProvider + MaterialApp
├── utils/
│   ├── theme.dart                 buildDarkTheme()/buildLightTheme(), coloreTesto() (colore
│   │                               testo/icone che segue il tema attivo), getCodiceColor(),
│   │                               costanti colori
│   ├── format.dart                formatDate/Ore/parseOre/dateToIso + nomi mesi/giorni it
│   ├── piano_mensile.dart         parser XLSX del piano turni mensile (Dart puro, testato)
│   ├── calendario_ics.dart        generaIcs(): file .ics con uno o più eventi (Piano turni:
│   │                               singolo turno su desktop/web, tutti i propri turni del
│   │                               mese ovunque); urlCalendarioBackend(): indirizzo GET del
│   │                               backend col .ics compresso (web su telefono). Dart puro, testato
│   ├── piano_cache.dart           cache dei piani decodificati: solo export condizionale
│   │                               (vedi Piattaforma web), impl. in piano_cache_io.dart
│   │                               (file JSON per mese) / piano_cache_web.dart
│   │                               (shared_preferences/localStorage)
│   ├── platform_check.dart        isDesktop/isMobile: export condizionale io/web di
│   │                               Platform.isX (dart:io non compila sul target web)
│   ├── geocoding_api.dart         client Dart puro di Nominatim (OpenStreetMap): risolve
│   │                               un indirizzo testuale in lat/lng per la mappa del tool
│   │                               Lista ospedali, testato con MockClient
│   ├── backend_api.dart           client Dart puro del backend condiviso ospedali (backend/,
│   │                               Go): GET /api/ospedali?citta=, testato con MockClient
│   ├── materiali_condivisi.dart   Dart puro, testato: MaterialeUsatoCondiviso (materiale usato
│   │                               condiviso sul backend), nomi dei mezzi, filtraPerMezzo
│   │                               (tool Materiali usati)
│   ├── campi_condivisi.dart       Dart puro, testato: file della lista dei campi personalizzati
│   │                               (campiInJson/campiDaJson) e unione con quella del dispositivo
│   │                               (unisciCampi), per Esporta/Importa in Campi dei servizi
│   ├── servizi_csv.dart           Dart puro, testato: serviziInCsv, i servizi in CSV per Excel
│   │                               (Impostazioni → Backup → Esporta servizi in CSV)
│   ├── comunicati.dart            Dart puro, testato: raggruppaPerMese/dataComunicato per il
│   │                               tool Archivio comunicati (data dal nome file AAAAMMGG,
│   │                               fallback su createdAt)
│   ├── tessere_tipi.dart          Dart puro, testato: tipi di tessera (code128/ean13/ean8/qr),
│   │                               etichette, valoreValidoPerTipo e barcodeDaTipo (oggetto
│   │                               Barcode di barcode_widget) per il tool Tessere
│   ├── prefs_keys.dart            chiavi SharedPreferences condivise col backup
│   │                               (Piano turni + Tools attivi + indirizzo del backend
│   │                               condiviso ospedali + sincronizzazione fogli turni)
│   └── tools_config.dart          catalogo dei tool disattivabili (id, titolo, icona,
│                                   attivoDiDefault): fonte unica per ToolsScreen e
│                                   Impostazioni → Tools attivi
├── db/
│   ├── database.dart              getDb() singleton sqflite, schema SQL, migrations
│   ├── models.dart                classi Dart (fromMap/toMap/copyWith) — 1:1 con le tabelle
│   ├── helpers.dart               TUTTE le funzioni CRUD + StatisticheData
│   └── backup.dart                exportBackup() + importBackup(); il filesystem/picker è
│                                    in backup_file.dart, export condizionale io/web (vedi
│                                    Piattaforma web)
├── providers/
│   └── app_provider.dart          AnagraficheProvider, TurniProvider, AssistenzeProvider,
│                                   StatisticheProvider, ToolsProvider, NavigazioneProvider,
│                                   TutorialProvider, AccountProvider (sessione utente-app:
│                                   login/cambio password/logout, sblocca i contenuti riservati),
│                                   TemaProvider (tema sistema/chiaro/scuro, Impostazioni → Aspetto)
├── navigation/
│   └── app_navigator.dart         Scaffold con NavigationBar (2-5 tab, IndexedStack, tab
│                                   selezionata per identità con l'enum _TabId); la tab Attività
│                                   unisce Turni e Assistenze con un SegmentedButton sotto
│                                   l'AppBar e inietta lì l'icona Anagrafiche; Attività+
│                                   Statistiche sono disattivabili insieme e Piano turni può
│                                   comparire come voce propria, entrambe da Impostazioni →
│                                   Navigazione (NavigazioneProvider)
├── widgets/
│   ├── codice_chip.dart           chip colorato per codici chiamata/uscita
│   ├── campi_servizio.dart        ValoriCampiServizio (valori dei campi personalizzati nella
│   │                               card del servizio) + PallinoColore (colore di un valore)
│   ├── anag_pickers.dart          PersonaPicker, OspedalePicker, MaterialePicker (RawAutocomplete + Aggiungi...)
│   ├── calendario_mensile.dart    CalendarioMensile<T>: vista calendario generica (turni e assistenze)
│   ├── turno_card.dart            TurnoCard: card condivisa tra turni_list e le viste filtrate
│   ├── assistenza_card.dart       AssistenzaCard: idem per le assistenze (lista, calendario, viste filtrate)
│   ├── nota_markdown.dart         NotaMarkdown: rendering markdown delle note, stile coerente col tema scuro
│   ├── tutorial_overlay.dart      avviaTutorial(): overlay spotlight a schermo intero (nessun
│   │                               package) per il tutorial di navigazione, vedi TutorialProvider
│   └── accesso_richiesto.dart     AccessoRichiesto (gate di login per un contenuto riservato,
│                                   nessuno Scaffold proprio) + LoginForm condiviso con
│                                   Impostazioni → Account
└── screens/
    ├── shared/
    │   ├── note_editor_screen.dart NoteEditorScreen: editor note a schermo intero, condiviso turno/assistenza
    │   └── cambia_password_screen.dart CambiaPasswordScreen (pagina, uso volontario da
    │                                    Impostazioni) + CambiaPasswordForm (contenuto riusato
    │                                    anche inline, forzato, da AccessoRichiesto)
    ├── anagrafiche/
    │   ├── anagrafiche_screen.dart CRUD associazioni/persone/ospedali/tipologie turno (spostato
    │   │                            da Impostazioni), raggiungibile dall'icona nell'AppBar di
    │   │                            Turni/Assistenze; export/import ospedali e geocoding compresi
    │   └── turni_filtrati_screen.dart TurniPersonaScreen/TurniOspedaleScreen: turni (e
    │                                   assistenze) in cui compare una persona/ospedale
    ├── turni/
    │   ├── turni_list.dart         lista + FAB + filtro assoc. + vista calendario (niente swipe/long-press,
    │   │                            v. Decisioni tecniche)
    │   ├── turno_form.dart         form crea/modifica turno (assoc., data, ore, tipol., eq.)
    │   ├── turno_detail.dart       dettaglio + lista servizi con riordino frecce
    │   └── servizio_form.dart      form crea/modifica servizio (codici, ospedale,
    │                                descrizione, campi personalizzati visibili)
    ├── assistenze/
    │   ├── assistenze_list.dart
    │   ├── assistenza_form.dart
    │   └── assistenza_detail.dart
    ├── statistiche/
    │   └── statistiche_screen.dart  card statistiche + filtro associazione (chip)
    ├── tools/
    │   ├── tools_screen.dart          elenco strumenti extra (Materiali usati, Piano turni,
    │   │                               Lista ospedali, Repository formazione), filtrato dai tool
    │   │                               attivi (ToolsProvider); nasconde Piano turni se spostato
    │   │                               in navbar (NavigazioneProvider)
    │   ├── piano_turni_screen.dart    calendario equipaggi/buchi dal foglio Google dei turni;
    │   │                               sincronizza in sottofondo i fogli salvati sul backend
    │   │                               condiviso (kPrefSyncFogliAttivo, default attivo); pulsante
    │   │                               per aprire il link del foglio nel browser
    │   ├── lista_ospedali_screen.dart cerca ospedali per nome/via/città/regione, raggruppati
    │   │                               per regione, pulsante Naviga (Google Maps o Waze) e
    │   │                               vista mappa con tutti gli ospedali geocodificati
    │   │                               (flutter_map + OSM); scarica ospedali per città o
    │   │                               regione dal backend condiviso (backend_api.dart) — la
    │   │                               configurazione del server è in Impostazioni
    │   ├── materiali_usati_screen.dart lista utilizzi attivi, stepper +/- quantità,
    │   │                               swipe elimina, ripristina (singolo/tutto); un'unica lista
    │   │                               con locali + condivisi sul backend (login richiesto per
    │   │                               questi); sotto l'AppBar selettore del mezzo + interruttore
    │   │                               "Condividi" (dove finiscono i nuovi); catalogo materiali e
    │   │                               mezzi scaricati in automatico all'apertura
    │   ├── materiale_usato_form.dart  form crea/modifica (materiale, quantità+unità, mezzo,
    │   │                               posizione, note), locale o condiviso secondo l'interruttore
    │   ├── materiali_screen.dart      gestione catalogo materiali: FAB aggiungi/rinomina/elimina
    │   │                               (doppioni case-insensitive bloccati: niente UNIQUE sul nome);
    │   │                               pulsante per scaricare il catalogo dal backend condiviso
    │   ├── repository_formazione_screen.dart apre nel browser l'unico link condiviso ai
    │   │                               materiali di formazione (impostato solo dalla pagina admin
    │   │                               del backend condiviso, non configurabile qui). CONTENUTO
    │   │                               RISERVATO: avvolto in AccessoRichiesto, richiede login.
    │   ├── archivio_comunicati_screen.dart elenco PDF caricati dall'admin, raggruppati per
    │   │                               mese; CONTENUTO RISERVATO (AccessoRichiesto, come sopra).
    │   │                               Tap su un comunicato → apriFileBinarioPiattaforma
    │   │                               (db/backup_file.dart) lo apre con un lettore PDF.
    │   ├── tessere_screen.dart        tool Tessere: lista delle tessere (solo locali) + FAB;
    │   │                               tap → MostraTesseraScreen (stessa classe nel file), la
    │   │                               tessera a schermo intero su fondo bianco e luminosità al
    │   │                               massimo (screen_brightness) perché la legga un lettore
    │   ├── tessera_form.dart          form crea/modifica tessera (nome, codice, tipo, note);
    │   │                               pulsante Scansiona solo su mobile/web (apre TesseraScanScreen)
    │   └── tessera_scan_screen.dart   fotocamera a schermo intero (mobile_scanner): legge il
    │                                   codice e torna valore + tipo rilevato al form
    └── impostazioni/
        ├── campi_servizio_screen.dart Impostazioni → Campi dei servizi: elenco (mostra/
        │                             nascondi, riordino, elimina con conferma, esporta/importa
        │                             la lista) + CampoServizioForm (nome, tipo, valori con colore)
        └── impostazioni_screen.dart Backup/ripristino (anche servizi in CSV) + versione app + configurazione del
                                      backend condiviso (indirizzo del server, sincronizzazione
                                      fogli turni) + Navigazione (pagina principale, disattiva
                                      Attività+Statistiche, Piano turni in navbar) + Aspetto
                                      (tema sistema/chiaro/scuro) + Campi dei servizi (apre
                                      campi_servizio_screen.dart) + Account (login/cambio
                                      password/logout utente-app). Le anagrafiche (associazioni/
                                      persone/ospedali/tipologie) sono in screens/anagrafiche/

backend/                            API Go+PostgreSQL dell'elenco condiviso ospedali (nome, via,
                                     città, regione, coordinate), dei link ai fogli turni mensili,
                                     del catalogo materiali, dei mezzi, del link al repository di
                                     formazione, degli account "utente-app" che sbloccano i
                                     contenuti riservati dell'app (Repository formazione, Archivio
                                     comunicati) e dei materiali usati condivisi (unica risorsa
                                     scritta dall'app, con login) + pagina admin statica; NON è
                                     un backend di sincronizzazione, vedi Decisioni tecniche.
                                     mezzi.go/materiali_condivisi.go: vedi il bullet "Materiali
                                     usati: mezzi e condivisione" in Decisioni tecniche.
                                     ospedali.go/fogli.go/materiali.go/formazione.go/utenti_app.go/
                                     comunicati.go: CRUD (o lettura/scrittura per formazione.go,
                                     un solo valore; create/list/delete/login/cambio-password per
                                     utenti_app.go; upload multipart per comunicati.go, PDF in una
                                     colonna bytea) di ciascuna risorsa. auth.go: JWT con ruolo
                                     (`admin`/`utente`) e i tre middleware di autenticazione
                                     (authMiddleware, utenteAuthMiddleware, contentAuthMiddleware),
                                     vedi Decisioni tecniche. calendario.go: rimanda come
                                     text/calendar il .ics che l'app web sui telefoni passa,
                                     compresso, nell'indirizzo (vedi Decisioni tecniche). Repository formazione e Comunicati
                                     sono "contenuti riservati": lettura protetta da
                                     contentAuthMiddleware, richiede login nell'app.
                                     backend/Dockerfile + docker-compose.yml sono solo per
                                     sviluppo locale (`docker compose up --build`) — in
                                     produzione il binario è incorporato nell'immagine web
.github/workflows/build-web.yml      CI Docker versione web (build Flutter + backend Go + nginx,
                                     un'unica immagine — build-backend.yml è stato rimosso)
Dockerfile                          build multi-stage: web Flutter (su /v1/) + binario backend Go +
                                     build React (react/, servita alla radice) + nginx
                                     (root: serve tutto il progetto, backend/ incluso)
docker-entrypoint.sh                avvia backend Go in sottofondo + nginx in primo piano
nginx.conf                          SPA fallback + cache statica + reverse proxy /api/ e
                                     /admin/ verso il backend Go + header X-Robots-Tag
                                     (sito non indicizzato, vedi Decisioni tecniche) +
                                     header di sicurezza, CSP di React, gzip, IP reale
                                     (vedi "Revisione completa" in Riscrittura React) +
                                     React alla radice (cache lunga su /assets/), Flutter su
                                     /v1/, /v2/ che rimanda alla radice
react/                              riscrittura in React, vedi "Riscrittura React (react/)"
windows/                            progetto CMake generato da flutter create --platforms windows
assets/icon/                        sorgenti icona app (SVG + PNG 1024×1024), vedi sotto
```

---

## Riscrittura React (`react/`)

Obiettivo: sostituire Flutter con la web app React (PWA installabile e
offline), anche su Android. Niente APK con Capacitor (scelta dell'utente del
2026-12-10: installare APK diventerà complicato); chi usa l'APK Flutter passa
alla web app con export e import del backup. Si procede per tappe;
il piano e il registro stanno nel secondo cervello dell'utente, non qui.
Finché la riscrittura non arriva alla parità, Flutter resta la versione
pubblicata e le release continuano come prima.

**Stack:** Vite + React + TypeScript, MUI (stessi colori di `theme.dart`),
react-router, `@sqlite.org/sqlite-wasm`, `vite-plugin-pwa` (Workbox),
Vitest. Versione dell'app: una sola per Flutter e React, quella di
`pubspec.yaml`, che `vite.config.ts` legge e passa all'app come
`__VERSIONE_APP__` (Impostazioni mostra "AmbuTurni v1.25.0+46 (React)",
come Flutter). `react/package.json` resta a 0.1.0 e non conta: prima la
versione veniva da lì, e nessuna release la alzava (2026-12-10).
Nell'immagine Docker lo stage di React copia anche `pubspec.yaml`.

```
react/
├── vite.config.ts            base /, manifest PWA ("AmbuTurni", id e scope /, come Flutter),
│                              cache offline Workbox, versione iniettata in __VERSIONE_APP__
├── public/                   favicon, icone e robots.txt copiati da web/; service worker
│                              che tolgono i vecchi (flutter_service_worker.js, v2/sw.js)
└── src/
    ├── main.tsx, App.tsx     avvio: apre il database, tema, router, barra delle schede
    ├── tema.ts               temi MUI chiaro/scuro, coloreDaHex (ARGB Flutter -> CSS),
    │                          coloreLeggibile (testo colorato a 4,5:1), preferenza del tema
    ├── db/
    │   ├── schema.ts         schema SQL v20 copiato da database.dart, VERSIONE_DB,
    │   │                      MIGRAZIONI (dalla v21), campi iniziali dei servizi
    │   ├── motore.ts         parte sincrona: preparaDatabase (schema/migrazioni via
    │   │                      PRAGMA user_version), query, esegui, blocco (transazione)
    │   ├── worker.ts         SQLite nel Web Worker, file su OPFS (VFS opfs-sahpool);
    │   │                      messaggi uno alla volta, import dalla versione Flutter
    │   ├── datiFlutter.ts    legge il database della versione Flutter web da IndexedDB
    │   ├── client.ts         `db`: interfaccia Db asincrona che parla col worker
    │   └── tipi.ts           Db, Riga, Valore, Istruzione
    ├── backup/
    │   ├── formato.ts        leggiBackup: controlli e normalizzazioni dei formati vecchi
    │   │                      (RN "tables", date ISO, tipologie pre-v8, descrizione->orario)
    │   ├── backup.ts         esportaBackup/importaBackup compatibili con backup.dart,
    │   │                      preferenze nel backup, ricalcolo numerazioni e num_servizi
    │   ├── esportazioni.ts   JSON leggibile e CSV dei servizi (BOM, ";", date GG/MM/AAAA)
    │   ├── campiCondivisi.ts esporta/importa i campi dei servizi (ambuturni_campi_servizio)
    │   └── ospedali.ts       import/export degli ospedali
    ├── dati/                 modelli e letture (helpers.ts, campi.ts), Anagrafiche
    │                          (contesto con persone, ospedali, associazioni...), DatiContext
    │                          (contatore delle modifiche, useCaricamento)
    ├── stato/                StatoApp (navigazione, tools attivi, account, tutorial: i
    │                          provider Flutter), tools.tsx (elenco dei tool), ricordato.ts
    │                          (useRicordato: stato che sopravvive al cambio di scheda)
    ├── piano/                Piano turni senza interfaccia: xlsx.ts (lettore XLSX con
    │                          fflate), pianoMensile.ts (port di piano_mensile.dart, stessa
    │                          cache JSON), calendarioIcs.ts, salvaCalendario.ts (.ics nel
    │                          browser o dal backend sui telefoni), statoPiano.ts (stato
    │                          fuori da React), parser.worker.ts, xlsxDiProva.ts (per i test)
    ├── schermate/            attivita/ (turni e assistenze: lista, calendario, dettaglio,
    │                          moduli, note), anagrafiche/, Statistiche, piano/ (Piano turni,
    │                          ricerca volontario), tools/ (materiali, ospedali con mappa
    │                          Leaflet caricata a parte, tessere, formazione, comunicati),
    │                          impostazioni/ (backup, navigazione, aspetto, campi, tools,
    │                          backend, account, informativa privacy)
    ├── componenti/           Pagina (barra in alto, indietro, FAB, avviso modifiche non
    │                          salvate), Dialoghi (conferma, testo, avvisi), Tutorial,
    │                          CalendarioMensile, Selettori, Equipaggio, CampiServizio,
    │                          Accesso, Sezione (anche RigaInterruttore), ScorriPerEliminare,
    │                          Note (note in Markdown, l'unico posto con react-markdown),
    │                          ErroreSchermata (errore di una schermata, con Riprova)
    ├── utils/                format.ts (date/ore), prefs.ts (localStorage), file.ts,
    │                          backend.ts (API condivisa), geocoding.ts, comunicati.ts,
    │                          tessere.ts, installazione.ts (pulsante Installa, ios(),
    │                          standalone()), rilevatoreCodici.ts (scanner delle tessere)
    └── test/                 dbMemoria.ts (database in memoria per i test in Node),
                               storageFinto.ts (localStorage finto)
```

**Comandi** (dentro `react/`):

```bash
npm install
npm run dev        # http://localhost:5173/
npm test           # Vitest
npx tsc -b         # controllo dei tipi (anche: npm run typecheck)
npx oxlint         # lint
npm run coverage   # righe non toccate dai test, report in coverage/
npm run build      # dist/, servita dall'immagine Docker alla radice
```

**Decisioni:**

- **SQLite in Wasm, non IndexedDB:** stesso schema e stesse query della
  versione Flutter, backup JSON identico, e la stessa base funziona nel
  browser e nella WebView dell'APK. Il database vive in un Web Worker
  (l'API sincrona e OPFS funzionano solo lì) con il VFS `opfs-sahpool`, che
  non richiede gli header COOP/COEP: quelli romperebbero mappe e risorse
  esterne. Limite: una sola scheda alla volta, la seconda mostra un errore
  invece di aprire un database vuoto. Senza OPFS l'app parte con un database
  in memoria e Impostazioni avvisa che i dati non restano.
- **Schema dalla v20, migrazioni vecchie solo in Flutter:** un database più
  vecchio arriva qui solo come backup JSON, normalizzato da `leggiBackup`.
  L'interfaccia `Db` (tipi.ts) permette di provare backup e query in Node con
  un database in memoria.
- **Import del backup:** stesse regole di `importBackup` in Flutter (FK spente
  fuori dalla transazione, righe non valide scartate e contate,
  `campi_servizio` e `tessere` tenute se il backup non le contiene, preferenze
  ripristinate con le stesse eccezioni). In più le colonne di ogni riga si
  controllano con `pragma_table_info` prima di costruire l'INSERT: i nomi
  vengono dal file e non devono finire nella query senza controllo.
- **Preferenze con le chiavi di shared_preferences:** in localStorage con
  prefisso `flutter.` e valore JSON, come le scrive Flutter sul web. Le due
  versioni stanno sullo stesso indirizzo, quindi React trova le preferenze
  già impostate in Flutter.
- **Servita alla radice (dal 2026-12-10; prima sotto `/v2/`):** manifest
  con `id`, `scope` e `start_url` `/` e nome "AmbuTurni", cioè la stessa
  identità del manifest Flutter (che non aveva `id`, quindi valeva il suo
  `start_url`): le app installate dal sito diventano React senza
  reinstallarle. Manifest chiamato `manifest.json` perché nginx non conosce
  `.webmanifest`. Vite mette l'hash nei nomi dei file: in `nginx.conf`
  `/assets/` ha cache lunga `immutable` (sicura, al contrario di Flutter),
  il resto `no-cache`. Dettagli del passaggio in "React alla radice,
  Flutter su /v1/".
- **Aggiornamenti con conferma:** `registerType: 'prompt'`, l'utente preme
  Aggiorna; un ricaricamento automatico farebbe perdere un modulo a metà.
- **Stato che sopravvive al cambio di scheda:** in Flutter le schede restano
  montate (IndexedStack), qui le pagine si smontano. Filtri e ricerche usano
  `useRicordato`; il Piano turni tiene piano, giorno e fogli in
  `piano/statoPiano.ts` (store con `useSyncExternalStore`), così non si
  riscarica il foglio a ogni ritorno sulla scheda.
- **XLSX letto a mano:** un .xlsx è uno zip di XML; `piano/xlsx.ts` lo apre
  con fflate e legge celle e stringhe condivise con espressioni regolari.
  SheetJS sarebbe stato molto più pesante per leggere solo dei valori. La
  decodifica gira in un Web Worker; i test costruiscono i file in memoria
  (`xlsxDiProva.ts`), con gli stessi casi di `piano_mensile_test.dart`.
- **Cache del piano condivisa:** chiave `piano_turni_cache_<aaaa-mm>` nelle
  preferenze e stesso JSON di Flutter, quindi le due versioni leggono la
  stessa cache.
- **Calendario sul web:** sul computer si scarica il .ics; su iPhone e
  Android il file passa da `/api/calendario.ics` del backend (compresso
  nell'indirizzo), come in Flutter, perché solo una vera risposta HTTP
  apre "Aggiungi al calendario".
- **Raggi degli angoli in px:** in `sx` un `borderRadius` numerico è un
  multiplo di `shape.borderRadius` del tema (12): `2` vale 24px e un
  riquadro di 44px diventa un cerchio. Si scrive in px (`'8px'`), con gli
  stessi valori dei `BorderRadius.circular` di Flutter.
- **Pulsante "Installa l'app" in Impostazioni:** Chrome ed Edge mandano
  `beforeinstallprompt` una volta sola, spesso prima che si apra
  Impostazioni: `utils/installazione.ts` lo trattiene da subito (main.tsx lo
  importa prima di React) e il pulsante chiama `prompt()`. Su iPhone non c'è
  API, la sezione spiega Condividi > "Aggiungi alla schermata Home". Aperta
  come app, o senza evento (Firefox, già installata, WebView dell'APK), la
  sezione non compare.
- **Import dalla versione Flutter web (2026-12-10):** Flutter
  (`sqflite_common_ffi_web`, pacchetto Dart `sqlite3`) salva il file in
  IndexedDB, database `sqflite_databases`: store `files` (`{name, length}`,
  qui `/ambulanza_turni.db`) e store `blocks` (pezzi da 4096 byte con chiave
  `[file, offset]`). IndexedDB e OPFS sono legati al dominio, non al
  percorso, quindi React li vede (prima da `/v2/`, ora dalla radice).
  `db/datiFlutter.ts` ricompone il
  file e controlla intestazione SQLite e `user_version` (dalla v20 a
  `VERSIONE_DB`); lo schema è lo stesso, quindi il file si copia così com'è
  con `importDb` del pool.
  - **Automatico solo al primo avvio** (il file OPFS non c'è ancora): chi ha
    già usato React non perde i suoi dati. Se il file copiato non si apre si
    riparte da un database vuoto. La pagina avvisa in tutti e due i casi.
  - **Manuale da Impostazioni** (Backup, "Importa dalla versione
    precedente", solo se i dati Flutter ci sono): conferma, poi sostituisce
    tutto e ricarica la pagina; se il file nuovo non si apre rimette quello
    di prima (`exportFile` prima dell'import).
  - Se il file `-journal` accanto non è vuoto, Flutter ha una scrittura a
    metà (scheda aperta mentre scrive, o chiusa durante una scrittura): il
    file principale da solo potrebbe essere incoerente, quindi niente copia
    e un avviso. Flutter sul web non usa WAL.
  - I dati di Flutter non si toccano: restano come copia di sicurezza.
    IndexedDB si apre senza mai crearlo (`databases()` e transazione di
    creazione annullata): un database vuoto creato da qui impedirebbe a
    Flutter di creare i suoi store.
  - Il worker ora esegue i messaggi uno alla volta (una coda di promesse):
    `importDb` è asincrono, e nessuna query deve trovare il database chiuso
    a metà sostituzione.
  - Impostazioni avvisa se il browser non ha concesso la persistenza
    (`navigator.storage.persisted()`; `persist()` si chiede all'avvio in
    `App.tsx`).
  - **Verificato**: `datiFlutter.test.ts` (ricomposizione, intestazione,
    versioni) e Chromium headless con la vera build web di Flutter e React
    sullo stesso dominio: file trovato (68 pezzi `ArrayBuffer`), import al
    primo avvio, nessun import alla ricarica, import manuale, nessun
    database IndexedDB creato in un browser senza Flutter.
- **React alla radice, Flutter su /v1/ (2026-12-10):** richiesta
  dell'utente, subito dopo l'import dei dati ("non possiamo fare
  direttamente React su / e copia?").
  - **Flutter web su `/v1/`** per un po' (scelta dell'utente), finché
    Flutter resta nel repo: serve se l'import automatico non riesce, per
    esportare un backup dai dati Flutter (stesso IndexedDB). Nel Dockerfile
    `--base-href /v1/` e niente `manifest.json`, così non si installa
    (`/v1/manifest.json` risponde 404 invece dell'index del fallback).
  - **Vecchio service worker Flutter** (scope `/`): Flutter 3.44+ ne genera
    già uno che si toglie da solo, ma chi ne ha uno più vecchio lo aggiorna
    scaricando `/flutter_service_worker.js`, che ora è
    `react/public/flutter_service_worker.js`: cancella le cache `flutter-*`,
    si toglie e ricarica. Da lasciare: con un 404 il browser terrebbe il
    vecchio.
  - **`/v2/`**: ogni indirizzo rimanda allo stesso alla radice (301; solo
    se il resto comincia con una lettera o una cifra, vedi "Revisione
    completa"), tranne
    `/v2/sw.js` (`react/public/v2/sw.js`), che toglie il service worker
    della vecchia React su `/v2/`. Senza, quello continuerebbe a servire la
    vecchia app dalla cache, e un rimando sul suo script ne farebbe fallire
    l'aggiornamento. Cancella solo le cache con lo scope `/v2/` nel nome
    (Workbox ce lo mette).
  - **Service worker React**: `navigateFallbackDenylist` per `/api/`,
    `/admin/`, `/v1/` e `/v2/`, che vanno sempre in rete: altrimenti la
    pagina admin del backend o la versione Flutter aprirebbero l'app React.
    I due service worker di pulizia restano fuori dal precache.
  - Il passaggio si prova senza toccare i dati: `/` di React importa da
    solo chi usava solo Flutter; chi aveva già usato `/v2/` ritrova i suoi
    dati React (OPFS è legato al dominio) e ha il pulsante in Impostazioni.
  - **Verificato** in Chromium headless con due immagini: prima quella
    vecchia (`ambuturni-web:prova`, Flutter alla radice e React su `/v2/`),
    poi la nuova con nginx.conf, la build React e Flutter con
    `--base-href /v1/` (l'immagine Flutter della CI non era in cache
    locale), con gli stessi profili. Solo Flutter: import su `/`, manifest
    `/`, un solo service worker. Con `/v2/` installata: la vecchia pagina
    finisce su React alla radice, resta solo il service worker di `/`,
    nessun import automatico, pulsante presente. Journal non vuoto: avviso
    e nessuna copia. `/admin/` e `/api/` non diventano l'app, `/v1/` è
    Flutter con gli stessi dati, `/v2/impostazioni` porta a
    `/impostazioni`. `nginx -t` ok.
- **Scanner delle tessere con ZXing dove il browser non legge i codici
  (2026-12-10):** l'utente ha segnalato che in React lo scanner non
  funzionava. React usava solo il `BarcodeDetector` del browser, che c'è
  su Chrome per Android e macOS ma non su iPhone, Firefox e Chrome per
  Windows e Linux: lì il pulsante "Scansiona il codice" non compariva.
  Flutter web invece leggeva ovunque (mobile_scanner usa ZXing).
  - `utils/rilevatoreCodici.ts`: `BarcodeDetector` del browser se c'è e
    `getSupportedFormats()` non è vuoto (su Android senza Google Play
    Services il costruttore c'è ma non legge niente); altrimenti la stessa
    API dal pacchetto `barcode-detector` (ZXing-C++ in WebAssembly),
    caricato con `import()` solo quando si apre la scansione (44 KB di JS
    più un .wasm di 946 KB, 415 KB compresso).
  - Il .wasm (`zxing-wasm/reader/zxing_reader.wasm?url`) lo serve l'app e
    finisce nel precache: il pacchetto lo scaricherebbe da jsDelivr, e la
    scansione non andrebbe offline. `zxing-wasm` è dipendenza diretta
    alla stessa versione esatta che chiede `barcode-detector` (3.1.8):
    `rilevatoreCodici.test.ts` controlla che coincidano, perché un .wasm
    diverso dal suo JavaScript non funziona. Aggiornando
    `barcode-detector`, aggiornare anche `zxing-wasm`.
  - Niente elenco di formati: si cercano tutti, come mobile_scanner in
    Flutter. Prima erano 7, e una tessera ITF, UPC o DataMatrix non si
    leggeva mai. Un formato che l'app non sa disegnare lascia il tipo
    scelto (`tipoDaFormato` dà null), come in Flutter.
  - Il pulsante compare dove c'è la fotocamera (`getUserMedia`). Video a
    1280 di larghezza se possibile, per le barre sottili dei codici 1D.
    Corretto anche un difetto: chiudendo la scansione mentre il browser
    chiedeva il permesso, la fotocamera restava accesa.
  - **Verificato** in Chromium headless (senza `BarcodeDetector`, quindi
    con ZXing) con una fotocamera finta (`--use-file-for-fake-video-capture`,
    video .y4m fatto con ffmpeg da un codice disegnato con JsBarcode):
    Code 128 `AMBU-12345` ed EAN-13 `4006381333931` letti e col tipo
    giusto. **Da provare sul telefono**: Chrome Android (BarcodeDetector del
    browser) e iPhone (ZXing).
- **Tessera più facile da leggere per il lettore (2026-12-10):** richiesta
  dell'utente ("per facilitare la lettura del codice cosa possiamo fare");
  scelte dell'utente tra le proposte: tutte e quattro.
  - **Codice nitido** (`Codice.tsx`): prima il codice a barre era stirato
    a tutta la larghezza (`preserveAspectRatio="none"` con larghezza 100%),
    e i moduli cadevano su frazioni di pixel, sfumati e di spessore
    irregolare. Ora JsBarcode disegna un'unità per modulo e la larghezza è
    `misuraNitida` (`utils/tessere.ts`): il massimo numero intero di pixel
    veri per modulo (`devicePixelRatio`) che sta nello spazio, con
    `shape-rendering="crispEdges"`. Il QR si genera con `scale` intero e si
    mostra a `pixelated`, lato = moduli × scala / dpr. Margini bianchi da
    standard: 12 moduli per le barre (Code 128 ne chiede 10, EAN 11 e 7),
    4 per il QR (prima 1). Il codice si misura sullo spazio libero
    (ResizeObserver): QR sul lato più corto, barre alte il 40% dello
    schermo.
  - **Schermo intero** appena si apre la tessera (Fullscreen API, il tocco
    sull'elenco vale come gesto dell'utente) e pulsante per entrare e
    uscire; si esce lasciando la pagina. Su iPhone l'API non c'è.
  - **Codice in orizzontale**: pulsante che ruota di 90° (CSS) codice e
    valore, così le barre usano la lunghezza del telefono (moduli più che
    doppi: Code 128 di 10 caratteri da 6 a 13 pixel veri su uno schermo
    3x). Scelta ricordata in `tessere_orizzontale` (solo React, fuori dal
    backup). Non per il QR.
  - **Promemoria luminosità** sotto il codice: il browser non la può
    alzare (Flutter lo faceva con screen_brightness).
  - **Verificato** in Chromium headless su due telefoni simulati (390×844
    a 3x, 412×915 a 2,625x): moduli interi (6, 13, 9, 18 pixel veri per
    modulo; QR a rapporto 1), schermo intero attivo, e gli screenshot di
    Code 128, EAN-13 e QR, in verticale e in orizzontale, letti tutti da
    ZXing.
- **Popup del browser:** `window.open` va chiamato dentro il clic; con
  contenuti che arrivano dopo (PDF dei comunicati) si apre prima una scheda
  vuota e poi le si cambia indirizzo.
- **Revisione completa (2026-12-10):** controllo di tutta `react/` (più
  nginx, Docker e backend dove toccano l'app), con le correzioni scelte
  dall'utente ("correggi tutto"). Il rapporto completo sta nel secondo
  cervello dell'utente. Qui le decisioni che restano:
  - **`/v2/` senza open redirect:** il vecchio `rewrite ^/v2/(.*)$ /$1`
    trasformava `/v2/%5Cevil.example` in `Location: /\evil.example`, che il
    browser apre come `https://evil.example/`. Ora il resto dell'indirizzo
    passa solo se comincia con una lettera o una cifra e ha caratteri da
    percorso (location a regex); tutto il resto va alla radice.
  - **Compressione:** prima nginx non comprimeva niente, e il primo avvio
    scaricava 3,4 MB (con gzip 1,3). Il Dockerfile crea i `.gz` al livello
    massimo accanto ai file di React e di Flutter, nginx li serve con
    `gzip_static`; `gzip on` copre le risposte del backend.
  - **Header di sicurezza** per tutto il sito (`nosniff`, `Referrer-Policy`,
    `Permissions-Policy`, `X-Frame-Options`, `server_tokens off`), e una
    **CSP** solo per React (`location /` e `/assets/`, dove stanno anche i
    worker), definita una volta in una `map`. `add_header_inherit merge`
    (nginx 1.29.3+) fa valere gli header del server anche nei location che
    ne aggiungono altri: prima andavano ripetuti in ognuno. `connect-src`
    ammette solo il backend ufficiale, il foglio Google (l'export rimanda a
    `*.googleusercontent.com`), Nominatim e localhost: un backend scritto a
    mano o arrivato da un backup non riceve token né password. HSTS sta
    sull'nginx del server (`config-servi-server`), dove finisce il TLS.
    Verificato in Chromium: nessuna violazione aprendo le schermate, il
    foglio Google si scarica.
  - **IP vero per il limite ai login:** il container vede come mittente
    l'nginx del server, quindi `X-Real-IP` era lo stesso per tutti e
    cinque password sbagliate di chiunque bloccavano tutti. Ora
    `set_real_ip_from` (reti private) + `real_ip_header X-Real-IP`.
  - **Calendario fuori dai log:** `/api/calendario.ics` porta i turni nella
    query string, quindi `access_log off` (anche sull'nginx del server).
  - **Docker:** lo stage Flutter copia prima `pubspec.*` e poi solo `lib`,
    `web` e `assets` (prima `COPY . .` rifaceva la build Flutter a ogni
    modifica di qualunque file); cache di npm; il backend gira come
    `nobody` (`su -p` di busybox, che tiene le variabili d'ambiente);
    `HEALTHCHECK` solo su nginx (`/salute`, fuori dai log): Docker e Podman
    non riavviano da soli un container unhealthy, quindi il vecchio timore
    di riavvii a catena non vale. La cache della build nella CI non c'è:
    il driver docker di buildx non la esporta, e cambiare builder in un
    workflow di release che non si può provare in locale non valeva il
    rischio.
  - **Token legati alla password (backend):** il JWT porta `pv`, i primi 8
    byte dello SHA-256 dell'hash bcrypt, e `roleMiddleware` a ogni richiesta
    controlla nel database che l'account esista ancora e che l'impronta sia
    quella attuale. Così un cambio password, un reset dell'admin o un
    account eliminato chiudono subito tutte le sessioni (prima un token
    valeva 30 giorni comunque). Cambiando la propria password si riceve un
    token nuovo nella risposta (React e pagina admin lo salvano); con un
    server vecchio, che non lo manda, l'app esce. Chi ha la password
    provvisoria riceve 403 ovunque tranne sul cambio password: prima
    l'obbligo stava solo nell'interfaccia. Le risposte autenticate sono
    `no-store`. I token di prima del 2026-12-10 non valgono più: si rifà
    l'accesso una volta.
  - **Indirizzo del server solo https** (`indirizzoSicuro`; http solo per
    localhost): la password viaggerebbe in chiaro. Cambiare indirizzo fa
    uscire dall'account, perché il token è di un altro server.
  - **Dati:** salvataggi con `INSERT … ON CONFLICT(id) DO UPDATE`, mai
    `REPLACE`, che cancella e reinserisce la riga e con le chiavi esterne
    `ON DELETE CASCADE` porterebbe via le righe figlie. Ordine dei nuovi
    elementi `MAX(ordine) + 1` e spostamenti che rinumerano tutta la lista
    (prima due elementi potevano avere lo stesso ordine). `aggiornaValori`
    scrive solo se `campi` è ancora quello letto, così due modifiche
    vicine non si cancellano. Se una lettura delle anagrafiche fallisce
    restano le liste di prima, con l'errore in vista.
  - **Piano turni:** il lettore XLSX decomprime solo i fogli che servono e
    rifiuta file interni oltre 50 MB (zip bomb). Mese non leggibile da B2:
    il piano si vede con un avviso ma non va in cache né fra i fogli. La
    lettura gira solo nel worker (30 s al massimo): il ripiego sul thread
    principale bloccava l'interfaccia. Cache al massimo di 12 mesi. Un
    download superato da uno più recente non scrive niente. Il file `.ics`
    segue RFC 5545 (righe piegate a 75 ottetti, CRLF finale); **l'UID degli
    eventi resta quello di prima**: cambiarlo duplicherebbe gli eventi già
    importati. Il calendario per il backend resta compresso con `zlibSync`:
    `CompressionStream` è asincrono e `window.open` deve partire dentro il
    clic (iOS e Android bloccano il popup). Ricerca dei nomi senza accenti
    (`perRicerca`); "Apri foglio" apre solo `docs.google.com`.
  - **Caricamento:** schermate con `React.lazy` (subito solo Attività e
    Tools), librerie comuni in un chunk `vendor` (`codeSplitting` di
    Rolldown): all'avvio arrivano solo `index` (circa 75 KB) e `vendor`,
    le altre schermate quando si aprono.
    `ErroreSchermata` ferma l'errore di una schermata senza bianco totale;
    `vite:preloadError` ricarica una volta (al massimo ogni 60 s) quando un
    aggiornamento ha tolto i pezzi vecchi. ZXing resta nel precache, per lo
    scanner offline (scelta dell'utente ancora aperta).
  - **Moduli:** avviso "Uscire senza salvare?" sulla freccia indietro e alla
    chiusura della scheda (`beforeunload`). Il tasto indietro del telefono
    non è coperto: `useBlocker` di react-router vuole un data router, e
    l'app usa `BrowserRouter`. Un dialogo nuovo chiude quello aperto
    risolvendolo; il dialogo di testo può validare (coordinate degli
    ospedali). Le note non mostrano immagini (caricherebbero indirizzi
    esterni).
  - **Accessibilità:** rosso principale più scuro nel tema chiaro
    (`#C8304B`, 5,3:1) e più chiaro nello scuro (`#EF5A73`, 4,8:1); i testi
    nei colori delle tipologie passano da `coloreLeggibile` (4,5:1). Nome
    (`aria-label`) a pulsanti e campi senza etichetta, `aria-pressed` sui
    chip a scelta, `aria-expanded` sulle sezioni, righe con interruttore
    che sono un `label`, `CardActionArea` come `div` (dentro ci sono
    pulsanti, e un pulsante non ne contiene altri), tutorial come dialogo
    (Esc chiude). Icone maskable rifatte col disegno all'80%, dentro la
    zona sicura.
  - **Pulizia:** file grandi divisi (Impostazioni, Piano turni, Anagrafiche,
    Campi), funzioni doppie riunite (`due`, `pulito`, `coloreLibero`,
    `nomeTipologia`, rotella `Caricamento`), export inutili tolti,
    `"strict": true` scritto nei tsconfig (già il default di TypeScript 7,
    ma non degli strumenti con TypeScript 5), SQLite Wasm 3.55.0-build1,
    test per preferenze, client del backend, colori, ospedali, geocoding e
    stato del Piano turni. Avvisi di oxlint accettati: `only-export-components`
    (tocca solo il ricaricamento a caldo in sviluppo) e `set-state-in-effect`
    (letture dal database negli effetti, il caso per cui servono).
- **Privacy (2026-12-11):** dopo la revisione, su richiesta dell'utente.
  - **Fogli del piano turni solo con un account:** `GET /api/fogli` passa da
    `contentAuthMiddleware` (admin o utente-app). I fogli hanno nomi e turni
    dei volontari, e prima chiunque conoscesse l'indirizzo del server ne
    leggeva i link. React e Flutter sincronizzano solo con il token, e
    senza account non chiedono niente nemmeno con Ricarica (chi non ha un
    account incolla il link a mano). Gli APK già installati senza questa
    modifica ricevono 401 e la sincronizzazione, che è silenziosa, smette.
  - **Informativa** in `schermate/impostazioni/Privacy.tsx`
    (`/impostazioni/privacy`), da Impostazioni e dal modulo di accesso.
    Titolare: l'utente, come persona (gestisce il VPS). Nome, email e
    durata dei log stanno in tre costanti in cima al file. L'informativa
    descrive cosa fa l'app: va aggiornata quando cambia cosa arriva al
    server o ai servizi esterni (Google, OpenStreetMap, Nominatim).
  - **Avviso prima degli export** (backup JSON, JSON leggibile, CSV): i
    file contengono i dati dei servizi e i nomi dei volontari e non sono
    cifrati. Niente cifratura per scelta dell'utente: il backup deve
    restare leggibile dalla versione Flutter e il CSV da Excel.

---

## Schema DB

Nato identico all'app React Native (stesse tabelle, stessi CHECK, stessi indici)
per la compatibilità dell'import/export JSON. **L'app RN è stata dismessa
(2026-07)**: dalla versione DB 8 lo schema è libero di evolvere — la
compatibilità con i vecchi backup (RN e Flutter pre-v8) è mantenuta in
`importBackup`, che normalizza le righe dei formati precedenti.

Tabelle principali: `associazioni`, `persone`, `ospedali`, `tipologie_turno`,
`tipologie_assistenza`, `turni`, `servizi`, `assistenze`. `sync_meta` e
`deletions` (scaffolding per una sincronizzazione mai completata) sono state
rimosse in v10, vedi Decisioni tecniche.

`materiali` e `materiali_usati` (introdotte in versione DB 4, branch `feature/tools`)
non esistevano nell'app React Native. Sono incluse nel backup JSON
(`_backupTables` in `backup.dart`): un vecchio backup RN importato qui le
lascia semplicemente assenti.

`tessere` (v20, tool Tessere) tiene le tessere salvate sul device (nome,
`valore`, `tipo`, `note`): solo locale, nessuna sincronizzazione, inclusa nel
backup JSON (`_backupTables`). L'import la svuota solo se il backup la
contiene (`_tenuteSeAssentiNelBackup`, come `campi_servizio`): fino alla
1.24.0 non la svuotava mai, e le tessere già presenti sul device facevano
scartare quelle del backup per l'id doppio. Vedi il tool "Tessere" in
Decisioni tecniche.

Il DB è un singleton (`getDb()` in `database.dart`) aperto all'avvio in `main()`.
Le migrazioni vivono SOLO nel sistema versionato `_onCreate`/`_onUpgrade`
(versione corrente: `kVersioneDb` = 20); `_onOpen` esegue soltanto i PRAGMA
di connessione (WAL + foreign_keys). Le migrazioni si testano in
`test/db/migrazioni_test.dart` con `openTestDbAt` (DB su file creato con lo
schema vecchio, chiuso e riaperto con il vero `_onUpgrade`).

`ospedali` ha anche `via` (indirizzo testuale), `lat`/`lng` (coordinate da
geocoding automatico, v9) e `regione` (v11, stessa fonte): vedi il tool
"Lista ospedali" in Decisioni tecniche.

`materiali_usati` ha anche `mezzo` (v13, testo: il nome a due cifre del
mezzo, non una FK — i mezzi vivono sul backend condiviso).

`turni` e `assistenze` hanno `orario` (v14, testo corto tipo "12:00 - 18:00")
al posto della vecchia `descrizione`; i `servizi` tengono la loro
`descrizione`. Vedi "Orario al posto della descrizione" in Decisioni tecniche.

`campi_servizio` (v15) contiene le definizioni dei campi personalizzati dei
servizi (nome, tipo `TENDINA`/`COLORI`/`TESTO`/`NUMERO`, `ORARIO`/`COMBO`
dalla v17, `TABELLA_ORARI` dalla v18, `COMBO_RICERCA` dalla v19 o lo
speciale `SESSO_ETA` dalla v16 — dalla v19 senza CHECK sul tipo, controllato
dall'app, valori possibili in JSON,
`visibile`, `ordine`); i valori di ogni servizio stanno in
`servizi.campi` (JSON id campo -> valore). Vedi "Campi personalizzati dei
servizi" in Decisioni tecniche.

### Desktop (Windows/Linux/macOS)

`getDb()` rileva la piattaforma e chiama `sqfliteFfiInit()` + imposta
`databaseFactory = databaseFactoryFfi` prima di aprire il DB. Su Android usa il
driver nativo; nessuna distinzione nel resto del codice.

---

## Avvio & verifica

```bash
flutter pub get
flutter analyze          # deve passare senza errori (exit 0)
flutter run              # su device Android connesso o emulatore
flutter run -d windows   # per test rapido su Windows (richiede Visual Studio)
flutter run -d chrome    # per test rapido su web
flutter build apk        # APK debug/release
flutter build web        # build web (dist in build/web)
```

Dopo un `flutter create`/clone pulito, prima del primo `flutter run -d chrome`/
`build web` va rigenerato il worker SQLite (non versionato, vedi
`.gitignore` e Piattaforma web in Decisioni tecniche):

```bash
dart run sqflite_common_ffi_web:setup
```

## Gradle / Java

La build Android richiede **Gradle 8.14.3** (`gradle-wrapper.properties`), **AGP 8.11.1**
e **Kotlin 1.9.0 → 2.2.20** (`android/settings.gradle`): versioni minime imposte da
Flutter stable per Java 23 (Gradle ≥ 8.14, AGP ≥ 8.11.1, KGP ≥ 2.2.20 — sotto soglia
la build fallisce con "AGP/Gradle/KGP version too low"). Il workflow GitHub
Actions (`build-android.yml`) usa `flutter build apk`.

## Decisioni tecniche rilevanti

- **Corretti due refusi negli identificatori Dart**: `eq1AutostaId`/`eq2AutostaId`
  → `eq1AutistaId`/`eq2AutistaId` (in `models.dart` e i file che li usano) e
  `AssistezeProvider`/`AssistezeList` → `AssistenzeProvider`/`AssistenzeList`.
  Solo nomi Dart: le colonne DB erano già corrette (`eq1_autista_id` ecc.),
  quindi nessuna migrazione né impatto sul formato dei backup JSON.
- **`android:allowBackup="false"`**: il default includerebbe il DB (dati
  personali di terzi) nel backup automatico Android/Drive. Trasferimento solo
  via export/import JSON esplicito.
- **`sqflite_common_ffi`** per Windows: no-op su Android, codice identico ovunque.
- **`ConflictAlgorithm.replace`** negli insert: upsert idiomatico (`INSERT OR REPLACE`).
- **`tipologie` colonna unica multi-valore (v8)**: sostituisce `tipologia_id`
  (FK "primaria") + `tipologie_extra` (JSON), che esistevano solo per
  compatibilità con lo schema RN dismesso — per l'utente è sempre stato un
  campo unico multi-valore. Migrazione v8: ricostruisce `turni` (ALTER non
  rimuove colonne con REFERENCES) fondendo i due campi, FK disattivate
  durante `_onUpgrade`. Nomi risolti via `AnagraficheProvider.byIdTipologia`
  (anche in `TurnoCard`, concatenati con `·`); `importBackup` fonde i campi
  vecchi per i backup pre-v8, che restano importabili.
- **Tool "Piano turni"** (`piano_turni_screen.dart` + `utils/piano_mensile.dart`):
  porta nell'app il tool HTML/SheetJS che l'utente usava per analizzare il
  foglio Google mensile dei turni dell'associazione. Il foglio si scarica
  dall'endpoint `export?format=xlsx` (nessuna API key, basta la condivisione
  con link) e si legge col package `excel` — unico package aggiunto, il
  parsing a mano dello zip+XML non era realistico. Il parser è Dart puro
  (niente import Flutter) così è unit-testato (`test/utils/`, workbook
  costruiti in memoria col package stesso, nessuna fixture binaria) e gira
  in un isolate via `compute()` (il decode di ~30 schede bloccherebbe la UI).
  Struttura riconosciuta: schede "LUN 1"/"GIO DIURNO 5", blocchi H12/H24/
  ASSISTENZA/GETTONE (4 ruoli)/CENTRALINO (1-2 slot, turno dalla colonna B)/
  USCITA MEZZI (saltato); niente fasce nel parser, solo il testo del foglio
  in `SlotPiano.descrizione` (dal 2026-12-10, vedi "Piano turni: niente
  fasce preimpostate"); colonna C = titolare di turno, colonna D = possibili sostituti (mostrate
  affiancate nel dettaglio), entrambe vuote = buco. UI: calendario col
  pallino per fascia sui giorni con buchi, dettaglio equipaggi per blocco al
  tap (card in sequenza operativa fissa richiesta dall'utente: H24 m/p,
  centralino giorno, H12 m/p, H24 s/n, centralino sera, assistenze, gettoni),
  filtri ruolo persistiti (il Quarto è spesso scoperto per scelta: senza
  filtro i pallini sarebbero ovunque; dal 2026-11-30 sono un'icona filtro
  nell'AppBar con menù a tendina a spunte, non più chip sopra il
  calendario), ultimo URL in shared_preferences e
  ricaricato all'apertura, più archivio multi-mese ("aaaa-mm" → URL, come lo
  storico del tool HTML: ogni mese ha un suo foglio) con lista nel form
  (ogni voce ha copia-link negli appunti e rimozione; "Cambia foglio" svuota
  il campo URL, perché lì si arriva per incollare un mese nuovo) e
  bottom sheet dall'AppBar, e ricerca volontario per nome
  (`PianoMensile.cercaNome`, tap sul risultato → il calendario salta al giorno).
- **Piano turni → "Aggiungi al calendario"** (v1.4.0): pulsante sulle
  card dei blocchi che apre l'editor eventi del calendario di sistema
  precompilato via `add_2_calendar` — intent `ACTION_INSERT`, nessun permesso
  runtime, ma serve la `<queries>` nel manifest (package visibility Android
  11+; senza, fallisce solo su device reale, stessa famiglia di bug di
  INTERNET/WAL). Titolo "CVS (mattina/pomeriggio/sera/notte/centralino/
  gettone/assistenza/altro)" e nessuna descrizione, formato chiesto
  dall'utente (una prima versione metteva l'equipaggio nella descrizione:
  rimosso). Il colore verde chiesto per l'evento NON è impostabile: l'intent
  di inserimento non prevede un extra colore, l'evento prende il colore del
  calendario di destinazione (mitigazione: calendario dedicato verde lato
  Google Calendar). L'orario viene dalla colonna info del blocco nel foglio:
  terza riga per i blocchi a 4 ruoli ("18:30 - 23:30"), seconda riga per il
  centralino, dove la scheda diurna ha i due intervalli mattina/pomeriggio
  separati da "/" — divisi tra i due slot, che in UI hanno ciascuno il
  proprio pulsante sulla propria riga (l'intestazione della card mostra
  orario+pulsante solo se tutti gli slot condividono lo stesso orario).
  Nuovo campo `SlotPiano.orario` + `orarioParsed` e
  `PianoMensile.intervalloEvento`, che gestisce i turni a cavallo di
  mezzanotte (fine <= inizio → giorno dopo, via costruttore `DateTime` e non
  `add(Duration)` per non sbagliare di un'ora nelle notti di cambio ora
  legale). Blocchi senza orario riconoscibile: niente pulsante, non si
  inventano orari. Su desktop il plugin non esiste: snackbar "solo su Android".
- **Piano turni → segnalino "nome cercato" sul calendario** (v1.4.0):
  i giorni in cui il nome dell'ultima ricerca volontario è **in servizio**
  hanno un'icona persona ciano nell'angolo della cella (ciano perché non
  collide né coi pallini fascia né col kPrimary di selezione/oggi;
  nell'angolo perché i pallini in basso significano "ruoli scoperti").
  "In servizio" = `PianoMensile.giorniInServizio`: sostituto (colonna D), o
  titolare (C) senza sostituto segnato — un titolare con la D compilata è
  stato sostituito e quel giorno non lavora, quindi niente segnalino
  (richiesta esplicita dell'utente). La ricerca volontario invece continua
  a usare `cercaNome`, che elenca ogni comparsa. La stessa icona compare
  anche accanto al nome nelle card del dettaglio giorno (`_nomeConSegnalino`
  in `_rigaSlot`), con la stessa regola: sostituto sì, titolare sostituito no.
- **Backup v2: sezione `preferenze`** (v1.4.0): il backup completo
  include anche le preferenze del Piano turni (URL corrente, archivio
  "aaaa-mm" → URL dei fogli — come mappa decodificata, leggibile — e ultima
  ricerca volontario), che vivono in SharedPreferences e prima andavano
  perse nel restore su un device nuovo. Chiavi centralizzate in
  `utils/prefs_keys.dart` (condivise tra schermata e backup). L'import le
  ripristina solo se presenti e valide (backup v1/RN: le preferenze del
  device restano com'erano); la versione del formato è salita a 2 ma
  l'import continua ad accettare `>= 1`. I materiali NON c'entrano: erano
  già in `_backupTables` fin dalla loro introduzione.
- **Cache locale del Piano turni** (v1.4.0, `utils/piano_cache.dart`):
  l'endpoint export di Google genera l'XLSX al momento e `excel` decodifica
  l'intero workbook — secondi di attesa a ogni apertura per dati quasi
  immutati. Ogni piano decodificato viene salvato come JSON per mese
  (`SlotPiano.toMap`/`PianoMensile.fromMap`, roundtrip unit-testato) nella
  support dir; all'apertura (e sul tap di un foglio salvato) la cache
  compare subito e `_carica(silenzioso: true)` aggiorna in sottofondo senza
  spinner, preservando il giorno selezionato se il mese è lo stesso; un
  errore di rete accende l'icona di avviso già esistente accanto al mese.
  Cache illeggibile/valori sconosciuti = cache assente (si riscarica);
  rimuovere un foglio dai salvati elimina anche il suo file. Il pulsante
  ricarica resta non-silenzioso: feedback esplicito con lo spinner.
- **Tool "Magazzino Verde" rimosso** (2026-07): collegava un gestionale di
  magazzino esterno dell'utente (giacenze/movimenti via API JSON, scanner
  barcode/QR con `mobile_scanner`, contatore rapido "Conta" scollegato
  dall'API) — tolto su richiesta esplicita, l'associazione non lo usa più.
  Rimossi `magazzino_screen.dart`, `conta_screen.dart`,
  `scanner_barcode_screen.dart`, `utils/magazzino_api.dart`,
  `utils/scanner_errors.dart`, la dipendenza `mobile_scanner`, le chiavi
  `kPrefMagazzino*` (anche dalla sezione `preferenze` del backup) e la voce
  dal catalogo tool (`tools_config.dart`/`kToolMagazzino`). Il backend Go
  condiviso non è toccato: non ha mai avuto endpoint per il magazzino (solo
  ospedali/fogli/materiali).
- **Impostazioni → Tools attivi** (`_SezioneToolsAttivi`, `ToolsProvider`,
  `utils/tools_config.dart`): switch per attivare/disattivare i tool
  mostrati nella tab Tools, tutti attivi di default. `attivoDiDefault` in
  `ToolInfo` resta comunque generico (non hardcoded a `true`): un tool
  futuro collegato a un servizio esterno da configurare potrà ripartire
  disattivato, come faceva il Magazzino Verde prima della rimozione.
  Catalogo (id, titolo, sottotitolo, icona,
  attivoDiDefault) unico in `tools_config.dart`, usato sia da
  `ToolsScreen` (filtra `kToolsDisponibili` sugli id attivi, mappa
  id→schermata di destinazione tenuta separata perché Impostazioni non ne
  ha bisogno) sia da `_SezioneToolsAttivi` (uno `SwitchListTile` per voce).
  `ToolsProvider` (stesso motivo di `StatisticheProvider`: l'IndexedStack
  di `AppNavigator` tiene Tools e Impostazioni entrambe montate, senza un
  provider condiviso uno switch cambiato non farebbe aggiornare la lista
  già mostrata) salva l'insieme degli id attivi come `List<String>` in
  SharedPreferences (`kPrefToolsAttivi`); se la chiave non è mai stata
  salvata si applicano i default del catalogo, altrimenti si usa esattamente
  quanto salvato (anche lista vuota, se l'utente disattiva tutto — Tools
  mostra un messaggio invece della lista). Inclusa nel backup come le altre
  preferenze, ma con una differenza: in `importBackup` una lista vuota è un
  valore valido da ripristinare (a differenza delle stringhe vuote delle
  altre preferenze, scartate) — solo il campo assente (backup precedenti a
  questa funzionalità) lascia i default del device.
- **Tab unificata "Attività"** (Turni + Assistenze): scelta dell'utente tra
  le due alternative proposte (selettore vs lista unica mescolata) — vince
  il selettore `SegmentedButton` sotto l'AppBar perché lascia intatte le due
  liste (ricerca, filtri, calendario, FAB propri) toccando solo la
  navigazione. `_AttivitaTab` in `app_navigator.dart` tiene le liste in un
  IndexedStack (stato preservato nel passaggio) e inietta il selettore
  nelle loro AppBar col nuovo parametro opzionale `selettore` — unico punto
  di contatto; le liste restano usabili anche da sole. NavigationBar da 5 a
  4 tab. Il nome attivo è
  mostrato in legenda e persiste tra i riavvii (`piano_turni_ultima_ricerca`,
  la stessa pref della ricerca): tipicamente si cerca il proprio nome una
  volta e da lì i propri turni si vedono a colpo d'occhio. Per questo il
  salvataggio della ricerca è passato da `dispose` a `onChanged`: il
  chiamante rilegge la pref subito dopo il pop, ma il dispose della route
  arriva solo a fine transizione — in dispose i segnalini sarebbero rimasti
  al nome precedente. Svuotare il campo di ricerca cancella anche i segnalini.
- **Anagrafiche spostate fuori da Impostazioni, raggiungibili da Attività**
  (`screens/anagrafiche/anagrafiche_screen.dart`): Associazioni, Persone,
  Ospedali e Tipologie turno (con tutto il loro CRUD, `_SezioneAnag<T>`
  condivisa, `_dialogNomeEColore`, export/import ospedali) non vivono più
  in Impostazioni — sono di uso frequente proprio mentre si compila un
  turno/un'assistenza (creazione al volo di una persona/ospedale nuovo),
  non un'impostazione. Raggiungibili con un'icona (`Icons.groups_outlined`,
  tooltip "Anagrafiche") nell'AppBar di Turni e Assistenze, iniettata da
  `_AttivitaTab` in `app_navigator.dart` tramite il nuovo parametro
  `azioniExtra` (`List<Widget>`, default vuota) che entrambe le liste
  aggiungono in coda alle proprie azioni — stesso meccanismo già in uso per
  `selettore` (un solo punto di contatto, le liste restano usabili anche da
  sole). `turni_filtrati_screen.dart` (`TurniPersonaScreen`/
  `TurniOspedaleScreen`) si è spostato con loro in `screens/anagrafiche/`.
  Impostazioni resta con Backup, Navigazione, Tools attivi, Backend
  condiviso e versione app.
- **Impostazioni → Navigazione: pagina principale + disattivazione
  Attività/Statistiche** (`NavigazioneProvider`, `kPrefPaginaPrincipale`/
  `kPrefAttivitaStatisticheAttive` in `prefs_keys.dart`): due impostazioni
  distinte ma correlate — quale pagina si apre all'avvio (Attività o Tools)
  e un solo interruttore per nascondere insieme le tab Attività (turni +
  assistenze) e Statistiche, per chi usa l'app solo per gli altri tool (es.
  solo Lista ospedali). Un solo switch per entrambe le tab,
  non due separati: le Statistiche aggregano proprio i dati di
  turni/assistenze, senza Attività non avrebbero nulla da mostrare — a
  differenza delle anagrafiche (bullet sopra), qui la richiesta esplicita
  era disattivarle insieme. Stesso motivo di `ToolsProvider` per il
  provider condiviso: `AppNavigator` e `ImpostazioniScreen` restano
  entrambe montate nell'`IndexedStack`, senza un provider uno switch
  cambiato in Impostazioni non aggiornerebbe da sola la `NavigationBar` già
  a schermo. **Selezione per identità di tab, non per indice numerico**
  (enum privato `_TabId` in `app_navigator.dart`): disattivare
  Attività/Statistiche toglie due voci dalla `NavigationBar`/`IndexedStack`,
  quindi le posizioni delle tab successive si spostano — tenere la tab
  selezionata per identità (`_TabId.impostazioni` ecc.) invece che per
  indice fa sì che la tab attualmente aperta resti selezionata alla sua
  nuova posizione senza alcun caso speciale; l'unico caso speciale reale è
  quando la tab sparita *era* quella selezionata, gestito ripiegando su
  Tools **senza sovrascrivere il campo di stato** — se le tab vengono
  riattivate più tardi la selezione originale torna a valere da sola.
  **Attività/Statistiche disattivate non possono mai essere la pagina
  principale**: invariante garantita dal provider stesso (in `carica()` e
  in `setAttivitaStatisticheAttive(false)`), non lasciata alla UI — se lo
  fosse, uno stato salvato incoerente (es. da un backup di un device con
  Attività ancora attiva) farebbe puntare l'avvio a una tab inesistente.
  `_tabSelezionata` (il campo, non la preferenza) viene allineato alla
  pagina principale in un `postFrameCallback` dopo `NavigazioneProvider.
  carica()`, stesso pattern asincrono già in uso per
  `AnagraficheProvider`/`ToolsProvider` in quel metodo: il default del
  campo (`_TabId.pianoTurni`) coincide con quello del provider prima del
  caricamento (vedi bullet sotto sui default), quindi non c'è alcun flash
  visibile in assenza di una preferenza salvata. Disattivare non tocca mai
  il database: turni, assistenze e statistiche restano intatti, solo le
  tab spariscono dalla navigazione (riattivandole, tutto torna visibile
  esattamente com'era).
- **Default di navigazione: Attività/Statistiche disattivate, Piano turni
  in navbar e come pagina principale** (richiesta esplicita dell'utente,
  applicata anche a device con turni/assistenze già registrati): il
  fallback di `NavigazioneProvider.carica()` per le tre preferenze assenti
  è stato scelto così deliberatamente, l'opposto del comportamento
  "storico" (Attività attiva/pagina principale, Piano turni nella tab
  Tools). Nessuna versione rilasciata ha mai scritto
  `kPrefAttivitaStatisticheAttive`/`kPrefPianoTurniInNavbar`/
  `kPrefPaginaPrincipale` (introdotte in questa stessa release): non esiste
  quindi un comportamento pregresso da preservare per chi aggiorna, il
  nuovo default si applica a tutti allo stesso modo, dati compresi (che
  restano intatti, vedi bullet sopra). Un utente che vuole tornare al
  comportamento con Attività in primo piano lo fa da Impostazioni →
  Navigazione, la stessa schermata di sempre.
- **Piano turni spostabile nella barra di navigazione**
  (`kPrefPianoTurniInNavbar`, `NavigazioneProvider.pianoTurniInNavbar`,
  terzo valore `pianoTurni` di `PaginaPrincipale`): interruttore
  indipendente da quello di Attività/Statistiche, per chi consulta il
  piano turni più spesso degli altri tool e non vuole passare da Tools
  ogni volta. Attivarlo **imposta subito Piano turni come pagina
  principale** (richiesta esplicita, non solo "aggiungilo alla navbar"):
  `setPianoTurniInNavbar(true)` scrive sia la preferenza sia la pagina
  principale in un colpo solo. Disattivarlo mentre è la pagina principale
  ripiega su Attività (se attiva) o Tools, stessa logica di
  `setAttivitaStatisticheAttive`. `ToolsScreen` nasconde la card Piano
  turni dalla lista quando è in navbar (sarebbe un accesso duplicato alla
  stessa schermata) — controllo indipendente da Tools attivi
  (`ToolsProvider`): un utente può tenere il tool "attivo" ma visibile solo
  in navbar, i due switch non si escludono a vicenda di proposito. Le
  funzioni di (de)serializzazione della pagina principale sono centralizzate
  in `_paginaAStringa`/`_paginaDaStringa` (`app_provider.dart`) invece di
  ripetere lo switch in ogni metodo: con tre valori possibili invece di due
  la codifica manuale sparsa sarebbe stata più facile da disallineare.
- **Tutorial di navigazione a schermo intero** (`widgets/tutorial_overlay.dart`,
  `TutorialProvider` in `app_provider.dart`): con la navigazione ormai
  configurabile in più modi (tab disattivabili, Piano turni spostabile in
  navbar), un nuovo utente rischia di non capire subito cosa c'è dietro
  ogni voce della `NavigationBar` — un overlay "a spotlight" evidenzia in
  sequenza ogni tab attualmente visibile con una card di spiegazione,
  mostrato in automatico una sola volta al primo avvio e rivedibile in
  qualsiasi momento dal pulsante "Rivedi il tutorial di navigazione" in
  Impostazioni → Navigazione.
  - **Nessun package** (`avviaTutorial` in `tutorial_overlay.dart`), stessa
    scelta "niente dipendenza per poco codice" del calendario mensile: un
    solo `OverlayEntry` con `CustomPainter` (`Path.combine` con
    `PathOperation.difference` per ritagliare il "buco" nello scrim scuro)
    e un `Completer` per restituire il controllo a chi ha avviato il
    tutorial una volta finito o saltato.
  - **Aree evidenziate calcolate dividendo la larghezza della
    `NavigationBar` per il numero di tab**, non con una `GlobalKey` per
    singola icona: `NavigationDestination` anima internamente una coppia
    `icon`/`selectedIcon` sovrapposta per la transizione Material 3, quindi
    due chiavi sullo stesso slot avrebbero rischiato un conflitto — una
    sola `GlobalKey` sul widget `NavigationBar` stesso, con un conto
    aritmetico sulla sua `RenderBox`, è più robusto e molto meno codice.
  - **Piano turni ha 3 passi invece di 1** (`_descrizioneTutorial` in
    `app_navigator.dart` restituisce una `List<String>`, non una singola
    stringa): è il tool più complesso dell'app, un solo passo avrebbe dovuto
    scegliere tra un testo generico ("c'è un calendario con dei buchi") o un
    unico paragrafo troppo lungo per una card. I passi extra condividono
    area e titolo del passo singolo degli altri tab (cambia solo la
    descrizione) e coprono: da dove arriva il foglio (sync automatica dal
    backend), il significato dei pallini per fascia e il tap per il
    dettaglio equipaggi, e la ricerca per nome col segnalino sul calendario.
  - **`TutorialProvider` condiviso** (stesso motivo di `ToolsProvider`/
    `NavigazioneProvider`): il pulsante di replay vive in
    `ImpostazioniScreen`, ma solo `AppNavigator` ha la `NavigationBar` reale
    da cui calcolare le aree — le due schermate restano entrambe montate
    nell'`IndexedStack`, quindi serve stato condiviso perché un tap
    nell'una faccia scattare l'overlay nell'altra. `richiesta` è un
    contatore incrementale (non un bool): sia il primo avvio mai completato
    (`carica()`) sia un replay esplicito (`richiediReplay()`) lo
    incrementano, e `AppNavigator` reagisce al *cambiamento* di valore, non
    al suo stato assoluto — altrimenti un tutorial già "vero" non
    ripartirebbe più al tap su "Rivedi". `kPrefTutorialCompletato` non è
    nel backup (come `kPrefPianoTurniUltimoMese`): è stato locale al
    device, e su un device nuovo ripristinato da un backup ha senso
    rivedere comunque il tutorial.
- **Permesso INTERNET nel manifest Android (v1.3.1)**: le build debug lo
  includono automaticamente, le release no — il Piano turni (prima feature di
  rete su main) falliva con "Failed host lookup" solo sull'APK release.
  Stessa lezione del PRAGMA WAL: i bug di piattaforma vanno verificati con
  una build release su Android reale, non solo in debug/desktop.
- **Vista calendario custom, nessun package** (`widgets/calendario_mensile.dart`):
  serve solo una griglia mese con marker colorati (pallini per associazione) e
  l'elenco del giorno selezionato — table_calendar & co. non giustificano la
  dipendenza (stessa politica di byId* vs package collection). Nomi di mesi e
  giorni hardcoded in italiano: tutte le stringhe di questo widget sono già
  fisse in italiano indipendentemente da `flutter_localizations` (aggiunta
  poi solo per i widget Material nativi, vedi bullet dedicato più sotto). Il
  giorno selezionato è stato della
  lista (non del calendario) perché il FAB lo usa per precompilare
  `dataIniziale` del form; la vista scelta (lista/calendario) persiste in
  shared_preferences, con chiave separata per turni e assistenze. La ricerca
  testuale resta solo in vista lista: un risultato sparso su più mesi non ha
  una rappresentazione utile a calendario. Nato come `CalendarioTurni`, reso
  generico (`CalendarioMensile<T>` con callback dataIso/colore/itemBuilder)
  quando calendario e ricerca sono stati estesi alle assistenze: `Turno` e
  `Assistenza` sono classi diverse e duplicare la griglia era peggio di tre
  callback. Per i pallini `getAssistenze` ora denormalizza anche
  `associazione_colore` (nuovo campo `Assistenza.associazioneColore`, escluso
  da toMap come `associazioneNome`) e supporta `ricerca` su descrizione/note.
- **Icona filtro col colore dell'associazione filtrata** (liste turni e
  assistenze, quindi anche vista calendario che ne condivide l'AppBar):
  mostra *quale* filtro è attivo riusando il colore già assegnato
  all'associazione, con kPrimary come fallback se non ne ha uno.
- **Filtro ruoli del Piano turni nell'AppBar (2026-11-30)**: i FilterChip
  dei ruoli occupavano una riga sopra il calendario; l'utente li voleva in
  alto, vicino alle altre icone, con un menù a tendina. Ora sono
  un'icona `filter_list` (prima delle actions, kPrimary se almeno un ruolo
  è escluso) che apre un `MenuAnchor` di `CheckboxMenuButton` con
  `closeOnActivate: false`: a differenza del `PopupMenuButton` delle liste
  turni/assistenze (scelta singola, si chiude al tap) qui si spuntano più
  ruoli di fila senza riaprire il menù. Stessa logica e stessa preferenza
  (`kPrefPianoTurniRuoliEsclusi`), cambia solo dove sta il controllo.
- **Azioni del Piano turni nel menù ⋮ (2026-11-30)**: col filtro ruoli le
  icone dell'AppBar erano sei e su telefono il titolo finiva troncato.
  Fuori resta solo l'icona filtro; Cerca volontario, Fogli salvati, Apri
  nel browser, Cambia foglio e Ricarica stanno in un menù ⋮
  (`PopupMenuButton` di voci `_AzionePiano`) su qualsiasi schermo. Una
  prima versione lasciava le icone sopra i 600 px e raggruppava solo sotto:
  scartata dall'utente, che vuole la stessa AppBar ovunque.
- **Card assistenze col colore dell'associazione (2026-11-29)**: il numero
  progressivo delle assistenze restava sempre kPrimary, mentre quello dei
  turni prende il colore dell'associazione. La card era duplicata in
  `assistenze_list.dart` e `turni_filtrati_screen.dart`: ora è un unico
  `AssistenzaCard` in `widgets/assistenza_card.dart`, speculare a
  `TurnoCard`. Anche `getAssistenzePerPersona` e `getAssistenzaById`
  denormalizzano `associazione_colore`, come già faceva `getAssistenze`.
- **Eliminazione solo dal cestino nel dettaglio**: rimossi swipe e long-press
  dalle liste turni/assistenze — ridondanti col cestino già nell'AppBar del
  dettaglio, e più a rischio di cancellazione accidentale.
- **Equipaggio 1ª/2ª parte affiancate nel dettaglio** (`_EquipaggioCard`,
  duplicata in `turno_detail.dart`/`assistenza_detail.dart` perché `Turno`
  e `Assistenza` sono classi diverse): riga per ruolo con i due nomi
  affiancati quando c'è un 2° equipaggio, invece di due blocchi impilati.
  Con un solo equipaggio resta l'elenco singolo. Solo la visualizzazione:
  il form resta con le due sezioni sequenziali.
- **Export JSON leggibile esteso alle assistenze**: `exportSemplificato()`
  produce anche `{'assistenze': [...]}` (stessa risoluzione nomi dei turni,
  senza tipologie/servizi che la tabella non ha).
- **Nomi file con timestamp leggibile** (`_timestampFile()`): `AAAAMMGG_HH_MM`
  al posto dei millisecondi epoch, illeggibili per l'utente.
- **`StatisticheProvider`**: le statistiche non si aggiornavano dopo un import
  perché `StatisticheScreen` caricava i dati una volta in stato locale, mai
  invalidato — e `IndexedStack` in `AppNavigator` tiene tutte le tab montate,
  quindi cambiare tab non la ricostruiva. Estratto un provider con lo stesso
  pattern `carica`/`ricarica` degli altri; `ImpostazioniScreen._import()` lo
  ricarica. Stesso motivo, stesso bug si ripresentava per ogni turno/servizio/
  assistenza creato, modificato o eliminato dalla tab Attività: `ricarica()`
  di `StatisticheProvider` mancava nei punti dove `TurniList`/`AssistenzeList`
  già ricaricano il proprio provider dopo essere tornate da `TurnoForm`/
  `TurnoDetail`/`AssistenzaForm`/`AssistenzaDetail` (`_apriDettaglio`,
  `_nuovoTurno`/`_nuovaAssistenza`) — aggiunto lì, stesso punto, stesso pattern.
- **Note in markdown, editor a schermo intero**: renderizzate con
  `flutter_markdown_plus` (l'ufficiale `flutter_markdown` è `discontinued` su
  pub.dev). `NotaMarkdown` (in `widgets/`) definisce uno style sheet esplicito
  perché i colori di default sono pensati per sfondo chiaro. Il vecchio
  dialog piccolo è sostituito da `NoteEditorScreen` (`screens/shared/`,
  condivisa turno/assistenza): scomodo scrivere/scorrere markdown multi-riga
  in poche righe. Nessuna barra di formattazione né anteprima (minimale). Il
  salvataggio passa da `toMap`/`fromMap`, non `copyWith`, che non può
  riportare `note` a `null` quando il campo si svuota.
- **Descrizione dei servizi in markdown**: stessa estensione a `Servizio.descrizione`
  (`NotaMarkdown` con `fontSize`/`color` opzionali per lo stile compatto già
  in `_ServizioCard`). Fino alla v1.18 il campo nel form stava in fondo e
  riempiva lo spazio libero (`CustomScrollView` + `SliverFillRemaining`);
  con i campi personalizzati (2026-11-12) l'utente l'ha voluta subito dopo
  l'ospedale, sopra i campi, sia nel form sia nella card: ora è un campo da
  4 a 10 righe in una `ListView` (la pagina scorre, la tastiera non manda
  in overflow).
- **`byId*` con try/catch**: evita `firstWhereOrNull` (richiederebbe il package `collection`).
- **Combobox `RawAutocomplete`** (`PersonaPicker`/`OspedalePicker`): controller/focus
  esterni, voce "Aggiungi..." per creazione inline; l'update dopo creazione
  passa da `didUpdateWidget`+`addPostFrameCallback` per non toccare il
  controller durante il build.
- **`PRAGMA foreign_keys = OFF` fuori dalla transazione nell'import**: dentro
  una transazione è un no-op silenzioso in SQLite. Le righe che falliscono
  l'insert non sono più scartate in silenzio: contate e segnalate nel messaggio finale.
- **`num_servizi` escluso dall'UPDATE in `saveTurno`**: è gestito solo da
  `_aggiornaNumServizi()`; includerlo lo azzererebbe a ogni modifica del turno.
- **`saveTurno`/`saveAssistenza` rinumerano anche l'associazione di provenienza**:
  se si sposta un turno su un'altra associazione, quella vecchia va rinumerata
  anche lei (altrimenti resta un buco); batch atomico invece di N update.
- **`TurnoCard` estratta in `widgets/`**: da classe privata di `turni_list.dart`
  a pubblica, condivisa anche da `turni_filtrati_screen.dart`.
- **Turni/assistenze per persona via OR sui 10 campi equipaggio**: niente
  tabella ponte persona↔turno (eredità dello schema RN).
- **Turni per ospedale via INNER JOIN + DISTINCT** su `servizi.ospedale_id`
  (DISTINCT evita duplicati con più servizi nello stesso ospedale).
- **Ricerca testuale in `getTurni`**: JOIN+DISTINCT su `servizi` solo se
  `ricerca` è valorizzata (altrimenti overhead/duplicati inutili). Debounce 300ms.
- **`PRAGMA journal_mode = WAL` in `_onOpen`, con `rawQuery`**: in `_schema`
  causava schermata nera su Android reale — SQLite rifiuta il passaggio a WAL
  dentro la transazione implicita di `_onCreate`/`_onUpgrade`, e su Android
  `execute()` mappa a `execSQL()` che rifiuta query coi risultati. Invisibile
  su desktop (sqflite_common_ffi), solo su Android reale.
- **Icona app con `flutter_launcher_icons`**: sorgenti in `assets/icon/`
  (verde pieno per Windows/legacy Android, trasparente per l'adaptive
  foreground). Rigenerare con `dart run flutter_launcher_icons` dopo aver
  cambiato le sorgenti.
- **CI Android in `ghcr.io/cirruslabs/flutter:3.44.0`**: elimina i ~10 min di
  setup Flutter/SDK a ogni run su runner effimero (dettagli e motivazioni nei
  commenti in testa a `build-android.yml`, per non duplicarli qui).
- **Pubblicazione web: un'unica immagine Docker (nginx + backend Go)**
  (`Dockerfile` alla radice + `.github/workflows/build-web.yml`): build
  multi-stage, stage 1 `ghcr.io/cirruslabs/flutter:3.44.0` (stessa immagine
  pinnata della CI Android, include già il setup di
  `sqflite_common_ffi_web:setup` non versionato) compila `flutter build web
  --release`; stage 2 `golang:1.25-alpine` compila il backend di `backend/`
  in un binario statico (`CGO_ENABLED=0`); stage 3 `nginx:1.30-alpine`
  (ramo stable pinnato dal 2026-11-26, prima `nginx:alpine` che seguiva la
  mainline: le patch 1.30.x arrivano da sole, il cambio di ramo si fa a
  mano quando esce il nuovo stable; `nginx.conf` verificato con 1.30.8 —
  `nginx -t`, fallback SPA, header, upload da 2 MiB) copia
  l'output statico Flutter, il binario e la cartella `public/` del backend,
  `nginx.conf` e `docker-entrypoint.sh` — nell'immagine finale non c'è
  toolchain Flutter né Go. `docker-entrypoint.sh` avvia il backend in
  sottofondo e nginx in primo piano (`exec nginx -g 'daemon off;'`, PID 1,
  riceve i segnali di `docker stop`): se il backend fallisce l'avvio (es.
  `DATABASE_URL` non configurato) nginx continua comunque a servire i file
  statici, solo `/api/*` risponde con errore — verificato lanciando
  l'immagine senza Postgres raggiungibile. `nginx.conf` fa anche da reverse
  proxy: `/api/` → backend su `/api/` (**pass-through, nessun prefisso
  tolto** — le rotte Go vivono sotto `/api/` anche quando il backend gira
  da solo senza nginx davanti, vedi bullet sotto sul perché), `/admin/` →
  backend su `/admin/` (pagina di gestione ospedali, percorso diretto per
  un URL più corto). Pubblicata sul GitHub Container Registry
  (`ghcr.io/<owner>/ambuturni-web`), push col `GITHUB_TOKEN` automatico del
  workflow, nessun secret PAT da gestire (migrato da Gitea il 2026-08-12,
  vedi bullet dedicato più sotto). Trigger sui tag
  `vX.Y.Z` (come `build-android.yml`, non a ogni push su `main`: la web app
  segue lo stesso versionamento dell'APK — questo ora vale anche per il
  backend, che non ha più un versionamento/trigger proprio), immagine
  taggata sia `latest`/SHA sia col nome del tag. Deploy sul server manuale
  — il workflow si ferma al push dell'immagine; la configurazione del
  backend (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_USERNAME`/`PASSWORD`, vedi
  `backend/.env.example`) va passata come variabili d'ambiente al container
  in produzione. `nginx.conf`: fallback SPA (`try_files` su `index.html`) e
  `Cache-Control: no-cache` su tutti i file statici (il browser tiene la
  copia ma la rivalida a ogni uso via ETag/304) — vedi il bullet dedicato
  sotto sul perché nessuna cache lunga è sicura per una build Flutter web.
- **Web che non si aggiornava dopo i deploy: colpa della cache `immutable`
  in nginx**: la prima versione di `nginx.conf` metteva `expires 30d` +
  `Cache-Control: public, immutable` su tutti i `.js`/`.wasm`/immagini,
  nell'assunzione (sbagliata) che Flutter generasse nomi file con hash.
  Flutter web invece NON versiona i nomi: `main.dart.js`,
  `flutter_bootstrap.js`, `flutter.js`, `sqflite_sw.js`, `sqlite3.wasm`,
  `assets/*` si chiamano uguali a ogni build. Con `immutable` il browser non
  rivalidava per 30 giorni il vecchio `flutter_bootstrap.js`, che contiene la
  versione del service worker (registrato come
  `flutter_service_worker.js?v=...`): il vecchio bootstrap ri-registrava il
  vecchio service worker, che serviva l'intera vecchia app dalla sua cache —
  e anche senza service worker il vecchio `main.dart.js` sarebbe rimasto
  comunque in cache un mese. Per questo dopo un deploy l'app spesso restava
  alla versione precedente finché non si faceva un hard-refresh. Fix:
  `no-cache` su tutto lo statico (dentro `location /`, niente più blocco
  regex): a ogni accesso il browser rivalida con richieste condizionali
  (304 se invariato, costo minimo) e scarica solo i file cambiati; col
  bootstrap fresco, `flutter.js` vede la nuova versione del service worker,
  la installa e carica l'app aggiornata. I nomi non-hashati sono un limite
  di Flutter web, non di questa config: se in futuro la build generasse
  asset fingerprinted, solo allora avrebbe senso reintrodurre una cache lunga.
- **Backend riscritto da zero in Go: da "sync generico" a "elenco condiviso
  ospedali"** (`backend/`, v10 lato client): il vecchio backend Node+Express
  (`ambulanza-sync`, tabelle generiche `users`/`records`, endpoint
  `/sync/push`+`/sync/pull` last-write-wins) sincronizzava l'intero DB
  dell'app, ma quella sincronizzazione non è mai stata completata lato
  client — nessuna chiamata la usava davvero, era solo schema scaffolding
  (`sync_meta`/`deletions`, rimosse in v10 — le colonne `is_synced` sulle
  altre tabelle restano invece: erano scritte/lette solo da quel
  meccanismo mai nato, ma toglierle ricostruirebbe ogni tabella per un
  beneficio nullo) e un TODO mai chiuso. Il backup
  JSON locale (Impostazioni → Backup/Ripristino, `db/backup.dart`) resta
  l'unico modo per spostare i dati tra device: **non è stato toccato**,
  scelta deliberata (rimuovere anche quello avrebbe lasciato l'utente senza
  alcuna rete di sicurezza per i dati). Il nuovo backend fa una cosa sola:
  espone un elenco ospedali condiviso (nome/via/città/coordinate) scaricabile
  per città, con una pagina admin per aggiungerli — non conosce affatto lo
  schema turni/persone/associazioni dell'app.
  - **Perché Go**: richiesta esplicita, oltre a essere già lo stack del
    gestionale Magazzino Verde (progetto separato dello stesso utente,
    stessa istanza Gitea) — coerenza tra i propri servizi. Libreria standard
    `net/http` con `ServeMux` (pattern `"GET /api/ospedali"`, `r.PathValue`,
    disponibili da Go 1.22): nessun framework HTTP, un'API di 6 endpoint non
    lo giustifica. `github.com/jackc/pgx/v5` per Postgres,
    `github.com/golang-jwt/jwt/v5` + `golang.org/x/crypto/bcrypt` per
    l'auth della pagina admin (stesso meccanismo username/password + JWT del
    vecchio backend, incluso il bootstrap dell'utente admin da
    `ADMIN_USERNAME`/`ADMIN_PASSWORD` al primo avvio), `google/uuid` per gli
    id — nessuna dipendenza evitabile con poche righe (CORS incluso, header
    manuali in `httputil.go`). `go.mod` dichiara `go 1.25` (imposto da
    `go mod tidy` in base alle dipendenze, non da preferenza): l'immagine
    builder è pinnata di conseguenza (`golang:1.25-alpine`).
  - **Tutte le rotte API vivono sotto `/api/`, PERMANENTEMENTE** (non solo
    dietro nginx in produzione): bug reale scoperto testando il backend
    standalone in locale, come da `backend/README.md`. Prima le rotte Go
    erano a livello radice (`/health`, `/ospedali`...) e `nginx.conf`
    toglieva il prefisso `/api/` inoltrando al backend — corretto in
    produzione, ma il client (`utils/backend_api.dart`) chiama sempre
    `$baseUrl/api/...` **anche** quando `baseUrl` punta al backend standalone
    (`go run .`/`docker compose` in `backend/`, senza nginx davanti): lì
    nessuna rotta rispondeva su `/api/health`, quindi `verificaConnessione`
    e ogni chiamata fallivano sempre, indipendentemente dall'indirizzo
    scritto dall'utente nel dialog di configurazione. Fix: le rotte Go sono
    ora registrate direttamente come `/api/health`, `/api/ospedali`, ecc.
    (solo `/admin/` resta a parte), e `nginx.conf` fa un puro pass-through
    (`proxy_pass http://127.0.0.1:3000;` senza path finale = nginx inoltra
    l'URI originale invariato, invece del precedente `.../;` che tagliava il
    prefisso) — stesso path funzionante sia in locale sia in produzione.
  - **Endpoint**: `GET /api/ospedali?citta=` pubblico (nessuna chiave: è
    quello che chiama l'app, filtro case-insensitive per match esatto,
    citta assente → tutto l'elenco) — `POST /api/ospedali`/`PUT
    /api/ospedali/:id`/`DELETE /api/ospedali/:id` protetti da JWT (solo la
    pagina admin). Risposta nello stesso formato nome/via/citta/lat/lng di
    `exportOspedali`/`importOspedali` lato client: un client può fare
    l'upsert per nome sulla risposta senza trasformazioni.
    `GET /api/citta` (pubblica anche lei): le città che hanno almeno un
    ospedale, `DISTINCT ON (lower(citta))` invece di un DISTINCT semplice —
    altrimenti "Milano"/"milano" inserite con maiuscole diverse dalla pagina
    admin comparirebbero come due voci, mentre `listOspedali` le tratta già
    come la stessa città (match case-insensitive). Usata dal client per far
    scegliere la città da un elenco invece di farla digitare alla cieca.
  - **Pagina admin** (`backend/public/admin/index.html`): HTML+JS vanilla
    servito come file statico da Go (`http.FileServer`), nessun framework
    frontend per una form di login + tabella + aggiungi/modifica/elimina.
    Token JWT in `sessionStorage` (sopravvive a un refresh della scheda,
    sparisce chiudendola). lat/lng inviate come numero JSON (`Number(...)`),
    non stringa: la decodifica JSON di Go in `*float64` è rigorosa sul tipo,
    a differenza del parsing permissivo che aveva il vecchio backend Node.
  - **Modifica e filtro nella pagina admin**: il pulsante "Modifica" di una
    riga precompila lo stesso form dell'aggiunta (`modificaForm`) invece di
    aprirne uno separato — una variabile `editingId` (null = modalità
    aggiungi) decide se `salva()` fa POST o `PUT /api/ospedali/:id`, col
    titolo/testo del pulsante aggiornati di conseguenza e un "Annulla
    modifica" per tornare alla modalità aggiungi senza salvare. `nome` non
    ha UNIQUE (vedi sopra), quindi la modifica è per `id`, non per nome: a
    differenza dell'import massivo, qui non serve upsert perché si parte
    sempre da una riga già esistente in tabella. Il campo di ricerca sopra
    l'elenco filtra lato client (`filtraTabella`, su nome/via/città) l'intero
    elenco già scaricato — niente nuove chiamate API a ogni carattere
    digitato, la lista degli ospedali condivisi è piccola.
  - **Import massivo da file** (`POST /api/ospedali/import`, pulsante
    "Importa da file" nella pagina admin): oltre al form di aggiunta singola,
    carica un intero file JSON e fa l'upsert per nome di tutte le righe in
    un'unica transazione (`upsertOspedali` lato Go in `ospedali.go`, stessa
    logica — e stesso scopo, bulk import — della funzione omonima lato
    client in `db/helpers.dart`). Accetta sia un array puro sia
    `{"ospedali": [...]}`: è lo stesso formato che l'app esporta da
    Impostazioni → Ospedali → Esporta, quindi un'associazione può esportare
    la propria anagrafica ospedali e un admin importarla nel backend
    condiviso senza alcuna trasformazione. `nome` non ha un vincolo UNIQUE
    nello schema (scelta di semplicità: l'unico scrittore era finora
    `createOspedale` una riga alla volta) — l'upsert quindi fa una `SELECT`
    di tutti gli id per nome prima del giro di `INSERT`/`UPDATE`, non un
    `INSERT ... ON CONFLICT`. Il file si inoltra al backend come testo grezzo
    (`file.text()` poi `body: testo`), senza riparsarlo/ristringificarlo in
    JS: è già JSON valido, non c'è motivo di decodificarlo e ricodificarlo
    nel browser. Testato via curl con array puro, formato wrapper,
    aggiornamento di un nome già presente, righe senza nome (scartate senza
    interrompere le altre) e corpo malformato (400).
  - **Docker locale vs produzione**: `backend/Dockerfile` +
    `docker-compose.yml` (backend Go + Postgres, `build: .` invece di tirare
    un'immagine da un registry) servono solo per sviluppare/testare il
    backend da solo, verificato end-to-end con `docker compose up --build`
    + curl (health, login, CRUD ospedali, filtro città, protezione JWT). In
    produzione questo codice **non gira da un'immagine propria**: è
    compilato dentro l'immagine web (vedi bullet sopra) — `build-backend.yml`
    è stato rimosso, `docker-compose.yml` non usa più `SYNC_IMAGE`.
  - **Client: indirizzo del backend configurabile, con un default
    condiviso** (`kPrefBackendUrl`/`kBackendUrlDefault` in
    `utils/prefs_keys.dart`, `https://ambuturni.maratuck.com/`): un'unica
    istanza gestita centralmente, quindi il tool funziona da subito senza
    configurazione. Il dialog di
    configurazione (`_ConfigServerDialog`, in `impostazioni_screen.dart` —
    vedi bullet sotto sullo spostamento) **verifica prima di salvare**: il
    pulsante principale chiama `BackendApi.verificaConnessione` (GET
    `/api/health`, non lancia mai eccezioni, timeout più corto — 8s — delle
    altre chiamate perché qui l'utente aspetta in un dialog) e solo se
    risponde salva; se fallisce mostra l'errore e il pulsante diventa "Salva
    comunque" (un secondo tap forza il salvataggio: il server potrebbe
    essere solo temporaneamente giù, non deve bloccare per forza — ma
    modificare di nuovo il testo dell'indirizzo fa ripartire da capo la
    verifica, non si "eredita" un bypass per un URL diverso).
    Il pulsante "Scarica ospedali" in Lista ospedali fa scegliere città o
    regione da un elenco (`_SceltaLuogoDialog`, `SegmentedButton` in cima per
    passare da `BackendApi.getCitta` a `getRegioni` — vedi bullet "Regione"
    sotto) invece di far digitare alla cieca — se il download dell'elenco
    fallisce resta comunque un campo libero come ripiego, il download vero
    (`GET /api/ospedali?citta=|regione=`) potrebbe funzionare anche senza
    quell'elenco. Scelto il luogo, scarica e fa l'upsert con la stessa
    funzione condivisa dell'import di backup (`upsertOspedali` in
    `db/helpers.dart`, estratta da lì per questo riuso — stessa logica, due
    sorgenti diverse: file JSON o rete). `BackendApi` (`utils/backend_api.dart`)
    è Dart puro e testato con `MockClient`.
  - **Configurazione del backend spostata in Impostazioni**: l'indirizzo
    del server viveva dietro l'icona ingranaggio di
    Lista ospedali, ma non è specifico di quel tool (lo riusano anche Piano
    turni e Materiali usati per fogli/materiali condivisi, vedi bullet
    sotto) — spostato in una nuova sezione collassabile "Backend condiviso"
    (`_SezioneBackendCondiviso` in `impostazioni_screen.dart`, stesso
    pattern collassato-di-default di Tools attivi), insieme a
    `_ConfigServerDialog` (portata lì di peso). Il download "per città/
    regione" resta invece in Lista ospedali: è contestuale a quella
    schermata, non una configurazione. `_SezioneOspedali`/altre schermate
    leggono comunque `kPrefBackendUrl` direttamente da SharedPreferences,
    non serve un provider condiviso (letto raramente, non a ogni frame).
  - **Regione: raggruppamento Lista ospedali + download per regione**:
    `Ospedale.regione` (v11, colonna nullable come lat/lng) si
    popola allo stesso modo delle coordinate — geocoding automatico
    (`GeocodingApi.geocodifica` ora chiama Nominatim con `addressdetails=1`
    e legge `address.state`, che per un indirizzo italiano è la regione) o
    inserimento manuale nel form Ospedale, con la stessa regola di priorità
    già in uso per lat/lng: se l'utente compila anche solo uno tra
    lat/lng/regione a mano, il geocoding automatico viene saltato del tutto
    (esteso da "solo lat/lng" a includere la regione, comportamento più
    prevedibile che aggiornare i singoli campi con priorità diverse). La
    funzione che scrive questi campi è stata rinominata da
    `aggiornaCoordinateOspedale` a **`aggiornaGeocodingOspedale`**, con lat/
    lng/regione tutti opzionali (si scrive solo ciò che viene passato — un
    aggiornamento parziale, es. solo regione da un `upsertOspedali`, non
    azzera le coordinate già presenti). Lista ospedali raggruppa la vista
    elenco per regione (intestazioni di sezione inline in una `ListView`,
    stessa filosofia "niente package" del calendario mensile — ordine
    alfabetico con un bucket "Senza regione" sempre in fondo) e il pulsante
    "Scarica ospedali" offre "Per città"/"Per regione" nello stesso dialog
    (vedi bullet sopra). Lato backend: colonna `ospedali.regione`
    (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, niente sistema di
    migrazioni lì — un solo campo non lo giustifica), `GET /api/regioni`
    gemella di `/api/citta` (stesso `DISTINCT ON (lower(...))`), filtro
    `?regione=` su `GET /api/ospedali` con priorità a `?citta=` se entrambi
    passati (nessun caso d'uso per l'AND). Pagina admin: campo Regione nel
    form e colonna in tabella, incluso nella ricerca lato client.
  - **Fogli turni sul backend, sincronizzati automaticamente**: nuova
    tabella `fogli_turni` (`chiave` "aaaa-mm" PRIMARY KEY, `url`) con
    lo stesso schema di fiducia di `/api/ospedali` — lettura pubblica
    (`GET /api/fogli`; dal 2026-12-11 solo con un account, vedi "Privacy"
    in Riscrittura React), scrittura solo da admin (`POST`/`DELETE`, pagina
    admin: card dedicata con form chiave+link e tabella). Nessuna scrittura
    dal client: l'app non ha alcun login (solo la pagina admin ce l'ha),
    quindi il client può solo scaricare, mai proporre un link al backend.
    Lato client, `PianoTurniScreen._sincronizzaFogliDalBackend` (chiamata
    da `_ripristinaPreferenze`, quindi a ogni apertura del tool) scarica
    `BackendApi.getFogli()` e fa un **merge additivo** nell'archivio locale
    (`kPrefPianoTurniFogli`): aggiunge solo le chiavi assenti, senza mai
    sovrascrivere un link che l'utente ha già incollato/verificato per quel
    mese — un aggiornamento silenzioso di un URL già in uso sarebbe più
    sorprendente che utile. Attivo di default (`kPrefSyncFogliAttivo`,
    assente = true) con uno `SwitchListTile` in Impostazioni → Backend
    condiviso; come il geocoding, è best-effort e silenzioso (nessun errore
    in UI, un backend vecchio senza l'endpoint o irraggiungibile non deve
    disturbare l'apertura dello strumento).
  - **Catalogo materiali sul backend**: stesso schema pubblico-
    lettura/admin-scrittura di ospedali/fogli, tabella `materiali(id, nome)`
    lato server (solo il nome: quantità/posizione sono per-device, il
    backend condivide solo l'anagrafica per popolare un catalogo su un
    device nuovo). `POST /api/materiali/import` mirror di
    `/api/ospedali/import` (upsert per nome, array puro o
    `{"materiali":[...]}`). Lato client, `upsertMateriali` in
    `db/helpers.dart` (match case-insensitive come il `MaterialePicker`,
    nessun aggiornamento sui match — un materiale ha solo il nome) e un
    pulsante "Scarica dal backend condiviso" nell'AppBar di
    `materiali_screen.dart`, duplicato identico (stessa funzione, stesso
    upsert) anche in `materiali_usati_screen.dart`: è la schermata usata
    più spesso durante il turno, prima per aggiornare il catalogo (es. un
    materiale nuovo aggiunto da un altro volontario) bisognava passare da
    "Gestisci materiali" solo per farlo comparire nel `MaterialePicker` del
    form di utilizzo. Lì non ricarica la lista utilizzi dopo il download
    (a differenza di `materiali_screen.dart`): il sync tocca solo il
    catalogo dei nomi, non gli utilizzi già registrati mostrati in quella
    schermata. (Il pulsante in `materiali_usati_screen.dart` è stato poi
    sostituito dal download automatico, vedi "Materiali usati: mezzi e
    condivisione" più sotto.)
  - **Pagina admin ridisegnata (2026-07-20)**: era un'unica pagina con tutte
    le sezioni impilate (login, form ospedale, import, tabella ospedali,
    fogli, materiali) — sempre più lunga da scorrere man mano che si
    aggiungevano sezioni, e la sezione "Utenti" non è mai esistita in UI
    nonostante `GET`/`POST`/`DELETE /api/auth/users` esistano lato backend
    (creabili solo via `curl`). Restano HTML+JS vanilla, nessun framework
    (stessa scelta di sempre per una form di poche schermate) ma:
    **navigazione a tab** (Ospedali/Fogli turni/Materiali/Utenti, sola CSS
    `display` toggle — i dati di tutte le sezioni si caricano insieme in
    `carica()` come prima, cambiare tab non fa nuove richieste); **nuova
    sezione Utenti** (crea/elenca/elimina, usa gli endpoint già esistenti;
    l'errore "non è possibile eliminare l'unico utente admin rimasto" del
    backend arriva già leggibile); **stati vuoto/caricamento** nelle tabelle
    (`renderTabellaGenerica`, condivisa dalle quattro sezioni) invece di una
    tabella bianca senza spiegazione; **toast di conferma** per le azioni
    riuscite (`toast()`, si autodistruggono dopo ~3s) — prima solo gli
    errori avevano un feedback, un salvataggio ok si vedeva solo dal form
    che si svuotava; **login con Enter** (form vero invece di un
    `onclick` sul pulsante). Verificato end-to-end con
    `docker compose up --build` + `curl` replicando le stesse chiamate che
    fa la pagina (login, CRUD ospedali, CRUD utenti incluso il rifiuto di
    eliminare l'ultimo, validazione mese/URL dei fogli) e controllo statico
    di sintassi JS/bilanciamento tag/funzioni `onclick` referenziate — non
    un click-through reale nel browser (nessun modo di interagire con una
    GUI da qui).
  - **Export/import per ospedali, fogli turni e materiali (2026-07-20)**:
    ospedali aveva già l'import (upsert per nome, `POST /api/ospedali/import`)
    ma non l'export; fogli turni e materiali non avevano né l'uno né l'altro
    dalla pagina admin — solo un form "una riga alla volta". L'**export è
    puramente client-side**: nessun nuovo endpoint serve, i dati sono già in
    `ospedaliCache`/`fogliCache`/`materialiCache` (le stesse variabili che
    riempiono le tabelle) — `scaricaJson()` li scarica come file `.json` via
    Blob + `<a download>`, senza passare dal server. Ogni categoria esporta
    lo stesso formato che il suo endpoint di import si aspetta (array o
    `{"chiave": [...]}`), quindi un file esportato da qui si reimporta qui,
    su un'altra istanza, o — per ospedali — dall'app stessa (stesso formato
    di `exportOspedali`/`importOspedali` lato client). Per **materiali**
    l'import lato backend esisteva già (`POST /api/materiali/import`, mai
    esposto in UI); per **fogli turni** mancava anche lato backend: aggiunta
    `upsertFogli` in `fogli.go` (stessa struttura di
    `upsertOspedali`/`upsertMateriali`, upsert per chiave dentro una
    transazione) e `POST /api/fogli/import`, con le stesse validazioni già
    in vigore per il form singolo (mese 01-12, url http/https — righe non
    valide scartate e contate, non bloccano l'intero import). I tre flussi
    di import condividono `importaFileGenerico()` lato pagina admin
    (endpoint/elemento errore/funzione di ricarica come parametri) invece di
    triplicare la stessa logica fetch-e-mostra-esito. Verificato con
    `docker compose` + `curl`: import con wrapper e con array puro, righe
    scartate per formato invalido, upsert (stessa chiave reimportata con url
    diverso → aggiornata non duplicata).
  - **Repository formazione**: un solo link condiviso (non una collezione)
    ai materiali di formazione dell'associazione — a differenza di
    ospedali/fogli/materiali non serve un elenco, solo "qual è il link
    attuale". Tabella `repository_formazione` con una riga singola forzata
    da `CHECK (id = 1)` (stesso idioma Postgres usato altrove per un
    singleton, invece di una tabella chiave-valore generica: nessun altro
    caso d'uso oggi la giustificherebbe). `GET /api/repository-formazione`
    pubblica (restituisce `url` vuoto se non ancora configurato, non un
    errore: è uno stato legittimo prima del primo salvataggio admin),
    `POST` protetta con la stessa validazione schema http(s) già in uso per
    i fogli turni. Pagina admin: nuova scheda "Formazione", un form a un
    solo campo che si precompila col link già salvato (upsert, non
    creazione). Lato client, tool "Repository formazione"
    (`repository_formazione_screen.dart`): **non un redirect invisibile**
    — apre il browser in automatico al primo caricamento riuscito (una sola
    volta, `_apertoAutomaticamente`, altrimenti un "Riprova" dopo un errore
    di rete riaprirebbe il browser una seconda volta senza che l'utente
    l'abbia chiesto) ma resta una schermata con stato vero: messaggio
    dedicato se il link non è ancora configurato, messaggio con "Riprova"
    se il server non risponde, pulsante "Apri di nuovo" altrimenti — così
    chi nega il popup del browser o lo chiude per sbaglio non resta bloccato
    su una schermata bianca senza spiegazione.
  - **Piano turni → pulsante "Apri il foglio nel browser"**: apre col
    browser esterno (`url_launcher`, già una dipendenza per Lista ospedali)
    il link del foglio Google così come incollato dall'utente (`_urlCtrl`),
    non l'endpoint `export?format=xlsx` usato internamente per scaricare i
    dati — quel link porta a un file, non alla pagina del foglio.
  - **Nessuno scoping multi-associazione sul backend**: ospedali, fogli
    turni, materiali e il link di formazione condividono lo stesso schema
    "un'unica istanza, tabella piatta" già scelto per gli ospedali — chi
    vuole dati isolati
    per la propria associazione fa girare la propria istanza del backend
    (indirizzo configurabile, vedi sopra) invece di condividere quella
    centralizzata di default. Se in futuro più associazioni dovessero
    condividere davvero la stessa istanza pubblica per fogli/materiali,
    servirebbe una chiave di scoping (non implementata: nessun caso d'uso
    reale oggi, aggiunta prematura).
- **`pubspec.lock` versionato**: raccomandazione Flutter per le app (non le
  librerie) — build riproducibili in CI. Gli step actions/cache (Gradle/pub)
  erano stati rimossi dal workflow perché, sulla vecchia istanza Gitea, senza
  un cache backend configurato facevano solo cache-miss silenziosi — non
  reintrodotti nella migrazione a GitHub Actions (2026-08-12, che invece un
  cache backend funzionante ce l'ha) perché il grosso del guadagno è già
  nell'immagine `cirruslabs/flutter` precompilata: possibile ottimizzazione
  futura, non fatta qui per non allargare la portata della migrazione.
- **Rinominata l'app "AmbuTurni"**: nome visibile e identificatori interni
  (package Dart `ambu_turni`, `applicationId` Android, CMake/Windows).
  **Eccezione deliberata**: il file SQLite resta `ambulanza_turni.db` — rinominarlo
  avrebbe fatto perdere l'accesso al DB già esistente sui device in uso.
  L'`applicationId` Android è cambiato: l'app installata con l'ID vecchio
  resta orfana (accettato esplicitamente).
- **`materiali_usati`: `quantita` INTEGER + `unita` TEXT** (non testo libero
  unico): permette i pulsanti +/- di modifica rapida.
- **Lezione v4→v5** (richiamata da regola 7): un edit in-place dello schema
  v4 senza bump di versione ha causato un crash su device che avevano già
  aperto l'app durante il test del branch (`onUpgrade` non scatta se
  `oldVersion == newVersion`). Ogni modifica a uno schema già rilasciato,
  anche solo aperto localmente, richiede bump + vera migrazione in `_onUpgrade`.
- **`posizione` con CHECK fisso** (`AMBULANZA`/`BOMBOLINO`/`ZAINO`): valori
  fissi, non un catalogo editabile (stesso pattern dei codici chiamata/uscita).
- **Nessuno storico materiali ripristinati (v5→v6)**: eliminato il soft-delete
  con flag `ripristinato`; ripristinare/eliminare ora è una DELETE vera.
- **Migrazioni consolidate nel solo `_onUpgrade` (v7)**: rimosso il vecchio
  `_runMigrations` idempotente (schema+ALTER a ogni apertura) — due sistemi
  paralleli erano l'origine della lezione v4→v5.
- **`CHECK (quantita >= 1)` (v7)**: prima solo un clamp in UI, non nel DB.
- **`materiale_id` con `ON DELETE CASCADE` (v6)**: eliminare un materiale
  elimina anche i suoi utilizzi, coerente con "nessuno storico".
- **Delete anagrafiche con conferma + messaggio su vincolo FK**: eliminare
  una voce ancora referenziata è bloccato dalle FK (voluto, a differenza dei
  materiali) ma prima falliva in silenzio; ora `_confermaEdElimina` intercetta
  l'errore FK e mostra un messaggio specifico.
- **Versione app in Impostazioni** (`_VersioneApp` in fondo alla schermata):
  letta a runtime con `package_info_plus` (`PackageInfo.fromPlatform()`)
  invece di duplicare la stringa a mano — riflette sempre `X.Y.Z+N` di
  quello che è stato davvero compilato, senza rischio di disallinearsi da
  `pubspec.yaml` a ogni release.
- **`MaterialeUsatoForm`: `createdAt` passato esplicitamente in modifica**:
  altrimenti l'UPDATE lo sovrascriverebbe a NULL.
- **`MaterialePicker` come catalogo con creazione inline**, non testo libero:
  evita doppioni incoerenti ("Garze" vs "garze").
- **`savePersona`/`saveOspedale`/`saveMateriale` restituiscono l'id**: i
  picker lo usano per l'auto-selezione, evitando ambiguità con gli omonimi.
- **Tools come 5° tab**, non sezione in Impostazioni: scala meglio per
  ospitare più strumenti in futuro.
- **Keystore di release**: PKCS12 in `%USERPROFILE%\keystores\`, letto da
  `android/key.properties` (gitignorato) se presente, altrimenti fallback
  debug. In CI arriva dai secret del repository GitHub
  `KEYSTORE_B64`/`KEYSTORE_PASSWORD`. Le release passate (v1.0.0, v1.1.0)
  sono state ri-firmate per uniformità: gli update via Obtainium richiedono
  la stessa firma tra versioni. **Rigenerato da zero il 2026-08-12** dopo la
  violazione del vecchio server Gitea (dove viveva come secret CI, quindi
  potenzialmente esposto): rottura deliberata della continuità di firma, chi
  ha già installato l'app deve disinstallare/reinstallare — vedi bullet
  sulla migrazione a GitHub Actions.
- **Piattaforma web** (`flutter create . --platforms web`): il blocco vero
  non era il target in sé ma tre dipendenze Android/desktop-only, trovate
  leggendo il codice prima di iniziare:
  - **DB**: `sqflite`/`sqflite_common_ffi` non esistono nel browser. Aggiunto
    `sqflite_common_ffi_web` (SQLite compilato in WASM, persistito in
    IndexedDB tramite un worker — binari generati con
    `dart run sqflite_common_ffi_web:setup` in `web/sqlite3.wasm` +
    `web/sqflite_sw.js`, non versionati, da rigenerare dopo un
    `flutter create`/clone pulito). `getDb()` sceglie `databaseFactoryFfiWeb`
    su `kIsWeb`. Due bug reali trovati solo lanciando l'app in Chrome (non da
    `flutter analyze`/`test`/`build web`, che passavano lo stesso):
    `getDatabasesPath()` lancia su questa implementazione ("getDatabasesPath
    is null") — su web si passa un nome fisso (`'ambulanza_turni.db'`) invece
    del path da `getDatabasesPath()`, che resta usato su Android/desktop;
    e la versione 0.4.x del pacchetto è troppo vecchia per la
    `sqflite_common` risolta da pub (compila ma va in eccezione a runtime,
    `Unsupported operation: unsupported result null`) — servita la 1.1.2,
    che a sua volta richiede `sqlite3 >=3.1.2`, incompatibile con
    `sqflite_common_ffi` 2.3.5 (import di `package:sqlite3/open.dart`,
    rimosso in sqlite3 3.x — errore di compilazione anche nativo, non solo
    web). Risolto con `sqflite_common_ffi: ^2.4.2` (aggiornato anche lui) +
    `sqlite3: ^3.1.2` pinnato esplicitamente. Lezione: per questa famiglia di
    pacchetti i vincoli in pubspec non bastano a garantire compatibilità
    runtime, serve lanciare l'app per davvero (coerente con la regola 8, qui
    estesa al web: browser reale, non solo `flutter analyze`).
  - **`dart:io` non condizionale = errore di compilazione sul target web**
    (non un'eccezione a runtime rimandabile): isolato dietro export
    condizionali (`if (dart.library.io)`) in tre punti — `database.dart`
    (branch `isDesktop`/`isMobile` per la scelta del `databaseFactory`, via
    `utils/platform_check.dart`), `db/backup.dart` (filesystem/file_picker/
    share_plus spostati in `db/backup_file_io.dart` vs `db/backup_file_web.dart`,
    riusata anche per l'export .ics del Piano turni, vedi sotto) e
    `utils/piano_cache.dart` (`piano_cache_io.dart`: file JSON per mese in
    directory di supporto; `piano_cache_web.dart`: stessa cache ma su
    `shared_preferences`/localStorage, path_provider non ha lì una directory
    persistente utilizzabile allo stesso modo).
  - **Backup su web**: `file_picker` non implementa `saveFile` nel browser
    (solo `pickFiles`, con `bytes` invece di un path reale). Export via
    `XFile.fromData` (bytes in memoria, nessun file scritto) passato a
    `share_plus`, che sul web tenta la Web Share API nativa e ricade da solo
    su un download via Blob URL se non disponibile (`downloadFallbackEnabled`,
    default `true`) — bump `share_plus` da `^9.0.0` a `^12.0.2` richiesto da
    `sqflite_common_ffi_web` (dipende da `package:web >=1.0.0`, incompatibile
    con `web ^0.5.0` di share_plus 9.x); import con `withData: true` per
    leggere i `bytes` invece del path (null sul web).
  - **`add_2_calendar`**: dichiara solo Android/iOS nel suo `pubspec.yaml`,
    nessuna implementazione web. Su desktop/web `_aggiungiAlCalendario` in
    `piano_turni_screen.dart` genera invece un file .ics (RFC 5545, orari
    "floating" senza Z/TZID — stesso orario locale passato finora all'intent
    Android, nessuna conversione fuso orario altrove nel codice) e lo salva
    con `salvaFilePiattaforma` di `backup_file.dart` (già generica: dialog
    "Salva come" su desktop, download/share sul web), invece di limitarsi a
    un messaggio "non disponibile".
  - **Icona web**: aggiunta sezione `web:` a `flutter_launcher_icons` in
    `pubspec.yaml` (stesso `app_icon.png`, sfondo/tema `#00A651`); nome e
    descrizione in `web/manifest.json`/`web/index.html` aggiornati a mano
    (il tool non li tocca).
- **Tool "Lista ospedali"** (`lista_ospedali_screen.dart`,
  `utils/geocoding_api.dart`, v9): sola consultazione degli ospedali già in
  anagrafica (creare/rinominare resta in Impostazioni → Ospedali, ora con
  campi `via` e lat/lng in più) — ricerca per nome/via/città, pulsante
  "Naviga" per ospedale (scelta tra Google Maps e Waze) e vista mappa con
  tutti gli ospedali geocodificati, toggle lista/mappa persistito come in
  turni/assistenze (chiave locale nella schermata, non nel backup, stesso
  pattern di `_kVistaCalendarioKey`). Attivo di default (`attivoDiDefault:
  true`): non richiede alcuna configurazione. Tre decisioni "nessuna API
  key", coerenti con Piano turni:
  - **Naviga → link universali, non intent/scheme nativi**: Google Maps
    (`https://www.google.com/maps/search/?api=1&query=...`) e Waze
    (`https://waze.com/ul?...&navigate=yes`, coordinate se disponibili
    altrimenti `q=` testuale) via `url_launcher` — entrambi risolvono
    l'indirizzo da soli, il pulsante funziona anche per un ospedale senza
    coordinate salvate e non serve alcuna voce `<queries>` nel manifest (a
    differenza di uno scheme diretto tipo `geo:`/`waze://`, un link
    http(s) è implicitamente visibile su Android 11+ e i due servizi lo
    intercettano da soli se l'app è installata). Scelta app: `PopupMenuButton`
    nella riga della lista (compatta), due pulsanti affiancati nello sheet
    del marker sulla mappa (più spazio, nessun tap in più).
  - **Mappa in-app con `flutter_map`** (tile OpenStreetMap, `RichAttributionWidget`
    con l'attribuzione richiesta dalla policy OSM): mostra solo gli ospedali
    con `lat`/`lng` valorizzate; funziona anche su Windows/web perché non è
    un plugin nativo (a differenza di add_2_calendar), solo rendering +
    richieste HTTP delle tile.
  - **Geocoding automatico via Nominatim** (`GeocodingApi.geocodifica`, Dart
    puro e testato con `MockClient`): risolve
    `via, città` in coordinate con uno User-Agent identificativo (richiesto
    dalla policy del servizio) e non lancia mai eccezioni — è un
    arricchimento best-effort per la mappa, non deve mai bloccare il
    salvataggio di un ospedale (app offline-first). Scatta in sottofondo da
    `_dialogOspedale` in Impostazioni dopo il salvataggio (non lo blocca) e
    solo quando l'indirizzo è nuovo o cambiato, non a ogni modifica banale
    (es. solo il nome) — per questo `saveOspedale` non tocca più `lat`/`lng`,
    scritte solo da `aggiornaCoordinateOspedale`, separata apposta perché un
    save successivo con indirizzo invariato non deve azzerarle. Chi fallisce
    (offline, indirizzo non risolvibile) resta comunque salvato senza
    coordinate: si ritenta semplicemente risalvando l'ospedale in
    Impostazioni (nessun pulsante di retry dedicato in Lista ospedali: c'era,
    rimosso su richiesta perché la sua icona — un mirino di localizzazione —
    veniva scambiata per "imposta la posizione dell'ospedale alla posizione
    GPS attuale del telefono", cosa che non ha mai fatto). Il form Ospedale
    ha anche due campi
    "Latitudine"/"Longitudine" opzionali (accettano sia punto che virgola
    come separatore decimale) per inserirle a mano — utile per una posizione
    più precisa di quella trovata da Nominatim (es. l'ingresso ambulanze
    invece del centroide dell'edificio) o quando l'indirizzo non è
    geocodificabile: se compilati hanno priorità e saltano del tutto il
    geocoding automatico. In modifica i due campi partono **sempre vuoti**
    anche se l'ospedale ha già coordinate (mostrate come hintText, di sola
    lettura) — bug corretto dopo la prima versione: precompilarli col valore
    esistente li rendeva "campi manuali" già valorizzati, quindi correggere
    solo via/città lasciandoli intatti veniva letto come "coordinate inserite
    a mano" invece che "campi vuoti", e il geocoding automatico non ripartiva
    mai più dopo la prima geocodifica riuscita.
- **Export/import della sola anagrafica ospedali** (`exportOspedali`/
  `importOspedali` in `db/backup.dart`, pulsanti nell'header della sezione
  Ospedali in Impostazioni, `_SezioneAnag.onExport`/`onImport`): a differenza
  del backup completo (distruttivo, sovrascrive tutto) serve a
  scambiare/condividere solo la lista ospedali, es. con un'altra
  associazione. Il file JSON esportato ha solo nome/via/città/coordinate,
  niente id/timestamp interni — l'import fa un **upsert per nome** (un
  ospedale già in anagrafica con lo stesso nome viene aggiornato, uno nuovo
  viene creato) invece di sovrascrivere tutto: il resto dei dati e gli
  ospedali non presenti nel file restano invariati. Accetta anche un backup
  completo come sorgente (ha comunque una chiave `"ospedali"`), per comodità.
  Le coordinate si scrivono così come sono nel file, **nessun geocoding
  automatico in import**: un upsert con molte righe farebbe una raffica di
  richieste a Nominatim che ne violerebbe la policy (max 1/s) — un ospedale
  arrivato senza coordinate le calcola risalvandolo in Impostazioni. Non
  testato (come `exportBackup`/`importBackup`, che dipendono dal file picker
  reale): stesso limite già accettato per quelle funzioni.
- **Tool nuovo con `attivoDiDefault: true` ma "invisibile" dopo un
  aggiornamento**: bug scoperto aggiungendo Lista ospedali. `ToolsProvider.carica()`
  applicava i default del catalogo SOLO se `kPrefToolsAttivi` non era mai
  stato salvato — chi aveva già toccato un solo switch in Tools attivi in
  passato (es. per accendere il Magazzino Verde) aveva quella chiave salvata,
  e un tool aggiunto dopo restava escluso per sempre dalla lista finché non
  lo si accendeva a mano, anche con default true. Corretto tracciando anche
  `kPrefToolsConosciuti` (id dei tool già "visti" su questo device): un id
  del catalogo assente da lì è nuovo, e prende il proprio default anche se
  `kPrefToolsAttivi` esiste già; un id già noto e disattivato esplicitamente
  resta rispettato. Aggiunto al backup accanto a `kPrefToolsAttivi` (stessa
  ragione: senza, un restore tratterebbe come "nuovi" tutti i tool già noti
  all'origine, riaccendendo quelli disattivati prima del backup). Coperto da
  test dedicati (`test/providers/tools_provider_test.dart`, primo test su un
  provider in questo progetto: gli altri erano tutti Dart puro/DB).
- **Giro di bug fix da code review multi-agente** (2026-07-20, tracciato in
  `TODO.md` durante il lavoro, poi svuotato): analisi sistematica di tutto il
  progetto (DB layer, state management, schermate, tool, backend Go) seguita
  da una sessione di fix quasi completa. Raggruppato per area invece di un
  bullet per voce, per non triplicare la lunghezza di questo file:
  - **DB/backup — perdita dati e atomicità**: `saveOspedale`/`upsertOspedali`
    non scrivono più `via`/`citta` a `null` quando la riga in arrivo non li
    valorizza (stesso pattern "solo se non vuoto" già in uso per
    lat/lng/regione) — prima, scaricare ospedali per città/regione o
    importare un JSON senza quei campi cancellava silenziosamente indirizzi
    inseriti a mano. `upsertOspedali`/`upsertMateriali` girano ora in
    un'unica `db.transaction()` invece di N scritture separate.
    `importBackup` protegge i cast "duri" su `version`/`tables`/righe di
    tabella (un file manomesso restituisce il messaggio "file non valido"
    invece di un `TypeError` non gestito) e ricalcola `num_servizi` da un
    `COUNT(*)` reale a fine import (`ricalcolaTuttiINumServizi`), non più
    verbatim dal backup — disallineato se righe di `servizi` vengono
    scartate. `_ricalcolaNumerazioneTurni`/`_ricalcolaNumerazioneAssistenze`
    unificate in `_ricalcolaNumerazione(db, tabella, assocId)`. Ricerca
    testuale (`getTurni`/`getAssistenze`) con `ESCAPE '\'` e `_escapeLike`:
    prima `%`/`_` digitati dall'utente erano wildcard SQL, non caratteri
    letterali. **Indice `idx_servizi_ospedale` su `servizi(ospedale_id)`**
    (migrazione v11→v12): "Vedi turni" di un ospedale faceva uno scan
    completo della tabella `servizi` senza — **testato solo su
    desktop/analyze, non ancora verificato su Android reale** (regola 8: va
    fatto prima della prossima release APK).
  - **Gestione errori mancante in salvataggi/eliminazioni**: `servizio_form.dart`,
    l'import backup in Impostazioni e i salvataggi in `anagrafiche_screen.dart`
    (violazione `UNIQUE` su un nome duplicato) non avevano try/catch —
    un'eccezione lasciava lo spinner acceso per sempre o falliva in silenzio.
    Stesso trattamento per `_carica`/`_eliminaTurno`/`_sposta`/`_modificaNote`
    in `turno_detail.dart`/`assistenza_detail.dart` e per il caricamento
    iniziale di `turno_form.dart`/`assistenza_form.dart`. **Eliminazione di un
    servizio ora chiede conferma** (dialog identico a turno/assistenza: prima
    il tap sul menu a tre puntini cancellava subito). Le frecce di riordino
    servizi si disabilitano durante l'operazione (`_riordinando`): tap multipli
    rapidi prima che `_carica()` tornasse potevano invertire l'ordine atteso.
    Il campo "Ore" di turno/assistenza rifiuta valori negativi nel validator
    (`formatOre` li scomponeva ore/minuti in modo scorretto, e inquinavano le
    somme in Statistiche).
  - **Piano turni**: il download dell'XLSX ora ha un `.timeout(20s)` (era
    l'unica chiamata di rete dell'app senza — una rete instabile bloccava lo
    spinner a schermo intero indefinitamente). Il completamento di `_carica`
    verifica che `_urlCtrl.text.trim()` coincida ancora con l'input di
    partenza prima di applicare lo stato: premere "Cambia foglio" durante un
    refresh silenzioso in corso non fa più ricomparire il piano appena
    cancellato. Il merge additivo della sincronizzazione dal backend condiviso
    ora esclude le chiavi in `kPrefPianoTurniFogliRimossi` (nuova preferenza,
    locale al device come `kPrefPianoTurniUltimoMese`): un foglio rimosso
    esplicitamente dai salvati non viene più "resuscitato" se il backend lo
    ha ancora.
  - **Widget/provider**: `colorFromHex` valida che l'input sia 6/8 cifre
    esadecimali (con o senza `#`) invece di lasciare che un valore senza `#`
    (es. da un backup modificato a mano) venga interpretato come decimale,
    producendo un colore quasi trasparente invece del fallback `null` atteso.
    `CodiceChip` tratta anche la stringa vuota come "nessun codice".
    `CalendarioMensile<T>` memoizza il raggruppamento per giorno in
    `didUpdateWidget` (ricalcolato solo se cambia `widget.elementi`, non a
    ogni build) e risincronizza il mese mostrato se `giornoSelezionato`
    cambia di mese da fuori senza far rimontare il widget. `avviaTutorial`
    ha una guardia globale anti-concorrenza (un secondo avvio mentre uno è
    già a schermo — doppio tap su "Rivedi tutorial" — veniva ignorato invece
    di inserire una seconda `OverlayEntry` irraggiungibile) e la card del
    passo è ora in un `ConstrainedBox` + `SingleChildScrollView` invece di
    poter eccedere lo schermo in landscape sui passi più lunghi. `tools_screen.dart`
    non fa più un null-check secco su `_destinazioni[t.id]` (un tool nel
    catalogo senza voce lì diventa un tap senza effetto, non un crash).
    `ToolsProvider.carica()` scrive le due `List<String>` in
    SharedPreferences solo se il valore risolto differisce da quello già
    salvato, non a ogni avvio incondizionatamente. `backend_api.dart`
    incapsula ogni `jsonDecode` in un'eccezione tipizzata (`_decodeJson`): un
    body 200 non-JSON (proxy/manutenzione) mostrava prima un errore grezzo.
  - **Piano turni, parser**: `parsePianoMensile` valida `giorno` contro i
    giorni reali del mese individuato da B2 (28-31), non solo `1..31` — un
    refuso nel nome scheda (es. "MAR 31" in un mese di 30 giorni) restava
    prima raggiungibile da `cercaNome`/`giorniInServizio` con una data che
    `DateTime` normalizzava silenziosamente su un altro giorno/mese.
  - **Materiali usati**: `_variaQuantita` fa rollback dello stato locale se
    la scrittura su DB fallisce (l'aggiornamento ottimistico prima restava
    "sporco" senza alcun feedback in caso di errore).
  - **Backend Go — sicurezza**: `checkJwtSecret()` (chiamata a inizio
    `main()`, prima di aprire qualunque connessione) termina il processo se
    `JWT_SECRET` è assente o coincide con uno dei placeholder noti del
    progetto (fallback Go, default `docker-compose.yml`, esempio in
    `.env.example`) — prima il server partiva comunque con un segreto
    pubblico, permettendo di firmarsi un JWT admin valido. `readJSON`/gli
    endpoint di import usano `http.MaxBytesReader` (1 MiB per il JSON
    generico, incluso il login non autenticato; 10 MiB per gli import
    massivi) contro un DoS a basso costo. Tutti gli handler usano
    `r.Context()` invece del `context.Background()` catturato a startup
    (rinominato `startupCtx`, usato solo per `connectDB`/`initSchema`/`seedAdmin`):
    una richiesta lenta o un client disconnesso ora annulla davvero la query
    invece di rischiare di esaurire il pool sotto carico. Login: rate limit
    in-memory per IP chiamante (`loginRateLimitato`/`loginRegistraFallito`,
    5 tentativi falliti / 5 minuti, chiave da `X-Real-IP` se dietro nginx
    altrimenti `r.RemoteAddr`) e confronto bcrypt a tempo costante anche per
    username inesistenti (`dummyHash`), che prima rivelava via timing quali
    username esistessero. Nuovi `GET`/`DELETE /api/auth/users`
    (`listUsers`/`deleteUser` in `auth.go`, protetti come gli altri endpoint
    admin): prima un account si poteva solo creare, mai vedere o revocare —
    `deleteUser` rifiuta di eliminare l'ultimo utente rimasto. `POST
    /api/fogli` valida che `chiave` abbia un mese reale (01-12, non solo il
    formato `\d{4}-\d{2}`) e che `url` inizi per `http://`/`https://`; la
    pagina admin (`public/admin/index.html`) renderizza comunque un link
    ai fogli solo se lo schema è http(s), come difesa in profondità per righe
    scritte prima di questo controllo. `docker-entrypoint.sh`: il backend
    gira in un loop di riavvio (backoff fisso 2s) invece che restare morto in
    permanenza dopo un crash successivo a un avvio riuscito — nessun
    `HEALTHCHECK` Docker sul container intero, di proposito: farebbe
    riavviare anche nginx per un backend mal configurato, contraddicendo la
    scelta (sopra) di lasciare nginx a servire i file statici anche a
    backend giù. (Superato il 2026-12-10: c'è un HEALTHCHECK solo su nginx,
    vedi "Revisione completa" in Riscrittura React.)
- **Aggiornamento dipendenze Flutter (2026-07-20), incluse le major**: fatto
  in una sessione dedicata separata dal giro di bug fix sopra (rimandato lì
  di proposito). `sqlite3` (^3.1.2→^3.5.0), `intl` (^0.19.0→^0.20.3), `uuid`
  (^4.4.0→^4.6.0), `flutter_markdown_plus` (^1.0.7→^1.0.12) e `flutter_lints`
  (^4.0.0→^6.0.0, nessun nuovo lint scattato: il set raccomandato v6 sembra
  anzi più permissivo su alcuni `prefer_const_constructors`) sono bump senza
  sorprese. `file_picker` ^8.0.7→^11.0.2 (non la 12.0.0-beta, evitata di
  proposito per una dipendenza dell'unico percorso di restore dei dati) ha
  **cambiato l'intera API pubblica**: `FilePicker` non è più un singleton
  (`FilePicker.platform.pickFiles(...)`) ma una classe con soli metodi
  static (`FilePicker.pickFiles(...)`/`FilePicker.saveFile(...)`) — aggiornati
  i tre punti d'uso in `backup_file_io.dart`/`backup_file_web.dart`.
  - **`package_info_plus` e `share_plus` restano fermi** (^9.0.1/^12.0.2,
    non le rispettive major ^10.x/^13.x) per un vincolo scoperto durante
    l'update, non ovvio dai soli numeri di versione: **`package_info_plus`
    ≥10.1.0 e `share_plus` ≥13.1.0 richiedono entrambi `win32` ^6.x, ma
    nessuna versione stabile di `file_picker` fino all'11.x incluso lo
    supporta** (tutte fisse su `win32` ^5.9.0 — solo la 12.0.0-beta è
    passata a ^6.x). Le tre dipendenze non sono risolvibili insieme oltre
    questo punto senza accettare la beta. Scelta: priorità a `file_picker`
    (bump reale 8→11, tocca l'import backup) sugli altri due, il cui bump
    sarebbe stato di impatto pratico minimo (solo lettura versione app e
    normale manutenzione) — `pub get` fallisce con un errore esplicito se in
    futuro si prova a spingerli oltre senza prima risolvere `file_picker`.
  - **Verificato**: `flutter analyze` (0 errori), `flutter test` (136/136),
    `flutter build windows --debug` (compila, l'app si avvia). Non testato a
    mano il click-through di export/import backup su un file reale — da
    fare prima della prossima release, area toccata dal cambio di API di
    `file_picker`.
- **`flutter_localizations` aggiunta (2026-07-20), solo per i widget Material
  nativi**: `showDatePicker` (selezione data in `turno_form.dart`/
  `assistenza_form.dart`) è l'unico punto dell'app che usa un widget
  Material standard invece di testo/UI custom, e senza
  `localizationsDelegates` mostrava mesi/giorni e i pulsanti OK/Cancel in
  inglese — stonato in un'app altrimenti interamente in italiano (vedi
  bullet sopra sul calendario custom, dove l'italiano era già hardcoded a
  prescindere). `MaterialApp` ora dichiara i tre delegate globali
  (`GlobalMaterialLocalizations`/`GlobalWidgetsLocalizations`/
  `GlobalCupertinoLocalizations`) e **`locale` fissato a `Locale('it')`**
  (non la lingua di sistema): coerente col resto dell'app, che non ha mai
  seguito la lingua del device. `flutter_localizations` è nell'SDK Flutter
  stesso (`sdk: flutter`, nessuna versione da scegliere), ma pinna `intl` a
  una versione esatta della release Flutter in uso (qui `0.20.2`, non
  `^0.20.3` come dopo l'ultimo bump dipendenze) — il vincolo in
  `pubspec.yaml` è stato ristretto di conseguenza, altrimenti `pub get`
  fallisce. Nessun impatto sul resto dell'app (nessun'altra schermata usa
  widget Material localizzabili) e nessuna nuova stringa da tradurre: il
  pacchetto localizza solo i widget standard di Flutter, non introduce un
  sistema di localizzazione da estendere alle stringhe dell'app.
- **Badge "quante volte compare" in Anagrafiche (2026-07-25)**: ogni voce di
  associazioni/persone/ospedali/tipologie turno in `AnagraficheScreen` ha ora
  un badge col numero di turni/assistenze/servizi in cui compare (richiesta
  esplicita: aiuta a individuare voci mai usate o da consolidare). Quattro
  nuove funzioni in `helpers.dart` (`contaOccorrenzeAssociazioni/Persone/
  Ospedali/Tipologie`), una query aggregata per tipo invece di una query per
  voce — l'anagrafica può contenere decine di persone/ospedali e N query
  scalerebbero male:
  - **Persone**: unpivot via `UNION ALL` dei 10 campi equipaggio +
    `COUNT(DISTINCT id)`, sommato tra `turni` e `assistenze`
    (`_contaPerEquipaggio`, funzione privata parametrizzata sul nome tabella —
    sempre un letterale interno, mai testo utente). `DISTINCT id` replica la
    stessa semantica OR di `getTurniPerPersona`/`getAssistenzePerPersona`: una
    persona in più ruoli sulla stessa riga conta una volta sola, non due.
  - **Ospedali**: `COUNT(DISTINCT turno_id)` su `servizi` **con `WHERE
    ospedale_id IS NOT NULL`** — un servizio senza ospedale assegnato
    (campo opzionale nel form) produrrebbe altrimenti un gruppo `NULL` nel
    `GROUP BY` che fa fallire il cast Dart a `String` in fase di lettura;
    bug reale, preso dal test dedicato prima di finire in produzione.
  - **Associazioni**: somma dei conteggi di `turni`+`assistenze` per
    `associazione_id`.
  - **Tipologie turno**: `tipologie` è la colonna multi-valore JSON (v8) —
    lette tutte le righe non vuote e decodificate in Dart (stesso
    `jsonDecode` di `Turno.fromMap`) invece di un unpivot SQL su un array di
    lunghezza variabile, più semplice per una tabella di questa dimensione.
  - **Ricalcolo**: `AnagraficheProvider.carica()` calcola le quattro mappe
    insieme alle liste; un nuovo `ricaricaConteggi()` le ricalcola da sole
    (senza rileggere le liste anagrafiche, che non cambiano quando si salva
    un turno) ed è chiamato da `TurniList`/`AssistenzeList` negli stessi
    punti in cui già ricaricano `StatisticheProvider` dopo un form/dettaglio
    — stesso bug-pattern già documentato per `StatisticheProvider`:
    `AnagraficheScreen` resta montata nell'`IndexedStack` di `AppNavigator`,
    senza questo refresh i badge sarebbero rimasti quelli di prima di
    ogni modifica a un turno/un'assistenza.
  - Coperto da un nuovo gruppo di test in `test/db/helpers_test.dart`
    (`Conteggi anagrafiche`), incluso il caso NULL di cui sopra.
  - **Ordinamento "Nome"/"Numero" per sezione**: due chip sopra la lista di
    ogni sezione (richiesta esplicita di seguito al badge). Ciclo a tre stati
    per campo (`_SezioneAnagState._toggleOrdinamento`): primo tap ordina
    crescente, secondo tap inverte, terzo tap torna all'ordine naturale
    (quello di `widget.items`, già "per nome" per tre sezioni su quattro —
    solo le tipologie hanno un ordine custom, il campo `ordine`). Stato di
    sola visualizzazione della sessione (`_ordinamento`/
    `_ordinamentoDiscendente`), non persistito e non incluso nel backup: non
    è una preferenza dell'anagrafica. Le frecce di riordino manuale delle
    tipologie (`onMoveUp`/`onMoveDown`) restano visibili solo con
    l'ordinamento naturale attivo: con "Nome"/"Numero" attivo la posizione in
    lista non rispecchia più il campo `ordine`, quindi spostare una voce
    sarebbe fuorviante.
- **Piano turni: apertura automatica al primo avvio + navigazione rapida tra
  mesi (2026-07-25)**: due richieste esplicite legate allo stesso archivio
  `_fogliSalvati` (chiave "aaaa-mm" → URL del foglio Google di quel mese, già
  esistente).
  - **Primo utilizzo**: prima `_ripristinaPreferenze()` decideva solo tra
    "c'è un URL salvato → carica quello" e "nessun URL → form vuoto",
    lasciando un utente nuovo davanti a un campo da compilare a mano anche
    se l'associazione ha già pubblicato il foglio del mese sul backend
    condiviso. Quando l'URL salvato è assente, la sincronizzazione dal
    backend (`_sincronizzaFogliDalBackend`, già esistente per il merge
    additivo in sottofondo) viene ora **attesa** invece che lanciata e
    dimenticata, e se l'archivio risultante contiene la chiave del mese
    corrente il piano si apre da solo (`_apriFoglioSalvato`, stessa funzione
    già usata dal tap su un foglio salvato). Per chi ha già un URL salvato
    il comportamento non cambia: la sincronizzazione resta in sottofondo,
    non deve ritardare l'apertura del piano che l'utente aveva già.
  - **Frecce ← → mese precedente/successivo**: nell'intestazione del
    calendario, accanto al nome del mese. Abilitate solo se il mese
    adiacente è tra i fogli salvati (`_fogliSalvati`, locale + sincronizzato
    dal backend) — a differenza di una paginazione qualunque, ogni mese ha
    un proprio link Google Sheets distinto (vedi bullet originale del tool):
    senza un URL noto per quel mese non c'è nulla da scaricare, quindi il
    pulsante resta disabilitato (icona attenuata, tooltip esplicito) invece
    di tentare un caricamento destinato a fallire. Stessa `_apriFoglioSalvato`
    di sopra, nessuna logica di caricamento duplicata.
  - **Nessuno scenario di rete lascia l'utente senza feedback**: verificato
    a mente ripercorrendo il codice (non solo assunto). Il download del
    foglio ha già un timeout di 20s e cattura `TimeoutException`/errori di
    rete in `_carica()` (preesistente); `getFogli()` del backend condiviso
    ha lo stesso timeout di 20s in `backend_api.dart`. Se il tentativo
    automatico al primo avvio non trova un link per il mese corrente (rete
    assente, timeout, o l'associazione non ha ancora pubblicato quel mese —
    i tre casi non sono distinguibili da qui, la sync è silenziosa di
    proposito) compare un banner informativo nel form (`_messaggioPrimoAvvio`,
    icona neutra `info_outline`, non lo stile rosso di `_errore`: non è detto
    che qualcosa sia "andato storto"). Si azzera al primo vero tentativo di
    caricamento (manuale o su un foglio salvato) in `_carica()`, altrimenti
    resterebbe visibile insieme a un piano già caricato con successo.
- **Bug del parser Piano turni: descrizione fascia e orario leggevano anche
  la colonna B (2026-07-25)**: trovato dall'utente confrontando col foglio
  reale (mai un'ipotesi mia, verificato cella per cella). Struttura vera di
  ogni riga del blocco a 4 ruoli: colonna A = contenuto informativo di quella
  riga (titolo blocco sulla riga del titolo, descrizione fascia sulla riga
  del Cs, orario sulla riga del Terzo, monte ore sulla riga del Quarto,
  ignorato), colonna B = **solo l'etichetta del ruolo** (AUT/CAP/SOC/ALL —
  Autista/Cs/Terzo/Quarto), colonna C = titolare, D = sostituti. Il codice
  concatenava A+B sia per la descrizione sia per l'orario
  (`'${testo(r + 1, 0)} ${testo(r + 1, 1)}'`), quindi appendeva il nome del
  ruolo in coda al valore mostrato (es. `"18:30 - 23:30 Terzo"` invece di
  `"18:30 - 23:30"`); stesso bug per l'orario del centralino (riga sotto il
  titolo). Ora entrambi leggono solo `testo(r + 1, 0)`/`testo(r + 2, 0)` —
  colonna B non viene mai letta dal parser, in nessun punto (superato: dal
  2026-10-22 per le righe "SOC/ALL", dal 2026-12-10 per il turno del
  centralino; mai per descrizione e orario). Nuovo gruppo di
  test "Foglio reale" in `piano_mensile_test.dart`: riproduce cella per
  cella un vero foglio "SERA/NOTTE" fornito dall'utente (colonna B compresa,
  con le etichette di ruolo), non solo frammenti sintetici minimi come gli
  altri test — regressione concreta invece che solo teorica. Lo stesso bug
  e la stessa correzione sono stati applicati in parallelo al porting Go del
  parser in un progetto separato (`Progetti/MOS`, temporaneo).
- **Migrazione CI/registry da Gitea a GitHub Actions (2026-08-12)**: il
  server che ospitava l'istanza Gitea del progetto è stato violato — repo
  spostato su GitHub (`enne139/ambuturni`, pubblico), dismessa ogni
  infrastruttura self-hosted per la CI. `.gitea/workflows/` rimosso,
  sostituito da `.github/workflows/build-android.yml`/`build-web.yml`:
  stessi trigger (tag `vX.Y.Z` + `workflow_dispatch`) e stessa logica di
  build, ma:
  - **Runner self-hosted (label `android`, >= 8 GB RAM) → runner
    GitHub-hosted `ubuntu-latest`** per entrambi i workflow: i runner
    standard GitHub-hosted (4 vCPU/16 GB RAM) coprono ampiamente il
    requisito, supportano nativamente i job `container:` (usati per
    l'immagine `ghcr.io/cirruslabs/flutter`) e hanno Docker/buildx già
    pronti — nessuna infrastruttura propria da tenere online, il motivo
    stesso della migrazione. Rimosso anche lo step di installazione manuale
    di Node.js nel container Flutter (necessario per l'act_runner di
    Gitea): i runner GitHub-hosted montano da soli il proprio Node dentro
    qualunque container di job per eseguire le action JS, senza bisogno che
    l'immagine lo includa.
  - **Container Registry Gitea → GitHub Container Registry (`ghcr.io`)**:
    `build-web.yml` pubblica su `ghcr.io/enne139/ambuturni-web` (stesso
    nome immagine, stesso schema di tag `latest`/SHA/`vX.Y.Z`).
  - **Niente più secret `REGISTRY_TOKEN` (PAT)**: sia il push su `ghcr.io`
    sia la pubblicazione della Release usano il `GITHUB_TOKEN` generato
    automaticamente a ogni run (permessi `packages: write`/`contents:
    write` dichiarati nel workflow) — un secret in meno da custodire e
    ruotare. `akkuman/gitea-release-action` (specifica di Gitea) è
    sostituita da `gh release create` (CLI preinstallata sui runner
    GitHub-hosted), in un job **separato** (`release`) che gira fuori dal
    container Flutter — non è detto che `gh` sia presente in
    un'immagine di terze parti pensata solo per build Flutter — e scarica
    l'APK come artifact dal job `build`.
  - **Restano solo due secret**: `KEYSTORE_B64`/`KEYSTORE_PASSWORD`. Il
    keystore è stato **rigenerato da zero**, non semplicemente ricopiato:
    viveva come secret sull'istanza Gitea violata, quindi potenzialmente
    esposto (vedi bullet "Keystore di release" più sopra per le
    conseguenze accettate esplicitamente dall'utente).
  - **`actions/upload-artifact` da v3 (SHA pinnato) a v4.6.2**: v3 è stato
    dismesso da GitHub nel frattempo (le run che lo usano falliscono), non
    una scelta di aggiornamento facoltativa — stesso motivo per
    `actions/download-artifact` (v4.3.0, nuovo nel job `release`).
    `actions/checkout` resta pinnato alla stessa versione/SHA di prima
    (v4.3.1): è la stessa action upstream, nessun motivo di cambiarla.
  - **Pacchetto `ghcr.io` privato di default anche con repo pubblico**: va
    reso pubblico a mano una tantum dalle impostazioni del pacchetto su
    GitHub, altrimenti il pull in produzione richiede un login.
  - **Nessuna azione lato codice applicativo**: la migrazione tocca solo
    workflow CI, `Dockerfile`/`.dockerignore` (path nei commenti, `.gitea`
    → `.github` nell'exclude list), `android/app/build.gradle` (commento) e
    `README.md`/`backend/README.md` (riferimenti a Gitea) — nessuna
    modifica a `lib/`, `backend/*.go` o allo schema DB, quindi nessun bump
    di versione DB né test manuale richiesti (regola 4, eccezione
    documentazione/CI).
  - **Bug trovato al primo run reale su `ghcr.io`**: `build-web.yml` faceva
    `buildx build --load` seguito da tre `docker push` sequenziali (SHA/
    latest/`vX.Y.Z`) — su un pacchetto appena creato ha fatto scattare il
    secondary rate limit del registry ("You have exceeded a secondary rate
    limit"), run fallita. Corretto in un unico `buildx build --push` con i
    tre `-t`: un solo giro di richieste al registry, layer condivisi tra i
    tag, pattern comunque più idiomatico per buildx multi-tag.
- **Account "utente-app" + ruoli nei JWT del backend condiviso (2026-09-02,
  primo passo di "Contenuti riservati" — vedi bullet successivo per
  Comunicati)**: fin qui il backend aveva un solo tipo di credenziali, gli
  account admin (tabella `users`) per la pagina `/admin/`. Richiesta
  esplicita dell'utente: un secondo tipo di account, creato **solo**
  dall'admin dalla pagina del sito (mai dall'app), che serve a sbloccare
  contenuti nell'app — non a gestire il backend. Primo tool a diventarne
  dipendente: Repository formazione (bullet a parte per quando la
  protezione è stata attivata).
  - **Tabella `utenti_app` separata da `users`**, non un campo `role` sulla
    tabella admin: un account-contenuto non deve mai poter transitare per i
    controlli riservati agli admin nemmeno per errore. `deve_cambiare_password`
    parte sempre `true` alla creazione (la password data dall'admin è sempre
    provvisoria) e si azzera solo dal cambio password riuscito.
  - **Ruolo (`role: "admin"|"utente"`) aggiunto alle claims JWT** (`auth.go`,
    struct `claims` con `jwt.RegisteredClaims` embedded): senza, un token
    utente-app varrebbe anche per le rotte admin, firmate con lo stesso
    `JWT_SECRET`. Tre middleware condividono `roleMiddleware(next,
    ruoliAmmessi...)`: `authMiddleware` (solo `admin`, tutte le rotte di
    scrittura esistenti + gestione utenti-app/comunicati), `utenteAuthMiddleware`
    (solo `utente`, l'unica rotta di scrittura lato utente: il cambio
    password), `contentAuthMiddleware` (`admin` o `utente`, sola lettura dei
    contenuti riservati). Tutti e tre scrivono lo username (`claims.Subject`)
    nel `context.Context` della richiesta (`usernameFromContext`): il cambio
    password identifica sempre il chiamante dal token, mai da uno username
    nel body, altrimenti chiunque potrebbe cambiare la password di un altro
    account indovinandone lo username.
  - **Effetto collaterale accettato**: i token admin già emessi prima di
    questo deploy non hanno `role` e non passano più `authMiddleware` — un
    admin già loggato deve rifare il login dopo l'aggiornamento del server.
    Stesso genere di rottura deliberata già accettato per JWT_SECRET/keystore.
  - **Cambio password obbligatorio al primo login, poi libero** (richiesta
    esplicita): `PUT /api/utenti/password` (`{passwordAttuale,passwordNuova}`,
    minimo 8 caratteri) verifica sempre `passwordAttuale` via bcrypt anche
    per il primo cambio — stesso schema di sicurezza del login, nessuna
    scorciatoia solo perché è appena arrivato un token fresco. Login
    (`POST /api/utenti/login`) restituisce anche `deveCambiarePassword`,
    letto dalla riga: dice all'app se mostrare subito la schermata di
    cambio password prima di lasciar entrare nei contenuti riservati (lato
    client, vedi bullet "Login utente-app lato client" e "Tool 'Archivio
    comunicati' lato client" più sotto).
  - **`utenti_app.go` mirror della parte admin di `auth.go`**: stesso
    `dummyHash` per timing costante, stesso rate-limiter di login condiviso
    per IP chiamante (budget in comune con l'admin, comunque sufficiente a
    fermare un bruteforce). A differenza di `deleteUser` (admin), `deleteUtenteApp`
    non ha il vincolo "non l'ultimo": zero utenti-app è uno stato legittimo,
    nessuna funzionalità del sistema ne dipende per esistere.
  - **Confine esplicito voluto dall'utente: la gestione degli account è SOLO
    della pagina admin del sito, mai dell'app Flutter** — l'app Flutter
    chiamerà solo login, cambio password e lettura dei contenuti riservati;
    creare/elencare/eliminare un utente-app resta un'azione della tab
    "Utenti app" in `backend/public/admin/index.html` (mirror della tab
    "Utenti" esistente, stesso pattern `renderTabellaGenerica`/`toast()`),
    mai un endpoint richiamato da `utils/backend_api.dart`.
  - **Verificato end-to-end** (nessun framework di test Go nel repo, come
    per le altre risorse): Postgres usa e getta via Podman + `go run .`,
    `curl` per l'intero flusso — login admin, login utente-app inesistente
    (401), un token utente-app rifiutato su una rotta admin e un token admin
    rifiutato su `PUT /api/utenti/password` (401 su entrambi, confermano il
    confine di ruolo), creazione utente-app con password provvisoria, cambio
    password con la password attuale sbagliata (rifiutato) e poi corretta
    (accettato, `deveCambiarePassword` torna `false` al login successivo),
    eliminazione — più uno smoke test di non regressione su `POST
    /api/ospedali` (continua a funzionare identico con un token admin).
- **Archivio comunicati (PDF) sul backend condiviso, protetto da login
  (2026-09-02)**: secondo tool a diventare "contenuto riservato" insieme a
  Repository formazione (bullet precedente), che con questo commit smette
  davvero di essere pubblica — `GET /api/repository-formazione` passa da
  handler nudo a `contentAuthMiddleware`.
  - **I PDF vivono dentro Postgres** (`comunicati.file_data bytea`), non su
    filesystem: decisione discussa esplicitamente con l'utente. Zero
    modifiche al deploy — stesso volume `pgdata` già persistito, nessun
    volume Docker dedicato da aggiungere né in `backend/docker-compose.yml`
    né in produzione — coerente con lo stile "niente infrastruttura nuova"
    già seguito per ospedali/fogli/materiali. Limite pratico accettato:
    adatta a documenti associativi (poche pagine), non a un archivio enorme.
  - **`comunicati.go`**: `listComunicati` restituisce solo i metadati (id,
    nome file, dimensione, data) — MAI `file_data`, che appesantirebbe
    inutilmente l'elenco; il download è l'endpoint a parte
    `GET /api/comunicati/{id}/file`. (Niente titolo/descrizione fin da subito:
    tolti nella revisione dello stesso giorno, vedi bullet successivo.)
  - **Upload multipart, non JSON**: `POST /api/comunicati` usa
    `r.ParseMultipartForm` dopo `http.MaxBytesReader(w, r.Body,
    maxComunicatoBytes)` (`httputil.go`) — `readJSON` non si applica
    a un body multipart. Validazione per contenuto: primi 4 byte
    del file uguali a `%PDF` (un file rinominato a caso non basta a farlo
    passare per un comunicato).
  - **`Content-Disposition` costruito con `mime.FormatMediaType`** (stdlib)
    invece di concatenare la stringa a mano: escaping corretto del nome
    file, evita un header injection da un nome file malevolo caricato
    dall'admin (difesa in profondità, l'upload è comunque protetto da
    `authMiddleware`).
  - **Lettura protetta da `contentAuthMiddleware`** (`admin` o `utente`,
    vedi bullet precedente sui ruoli JWT), scrittura (`POST`/`DELETE`) da
    `authMiddleware` (solo admin) — stesso confine "gestione solo dalla
    pagina admin" del bullet precedente: nessuno di questi due endpoint di
    scrittura verrà mai chiamato da `utils/backend_api.dart`.
  - **Pagina admin**: nuova tab "Comunicati" (form file, upload via `fetch`
    con `FormData` — niente `Content-Type` manuale, lo imposta il browser
    col boundary corretto — tabella con Scarica/Elimina).
    `caricaFormazione()` doveva anche lei aggiungere l'header
    `Authorization`: prima era una `GET` pubblica, senza l'header avrebbe
    iniziato a ricevere 401 col cambio sopra — trovato e corretto prima del
    test end-to-end, non dopo.
  - **Verificato end-to-end** come il bullet precedente (Podman + `go run
    .` + `curl`, incluso un vero PDF minimo generato al volo): `GET
    /api/repository-formazione` senza token ora dà 401; upload di un PDF
    vero, elenco, download con confronto **byte-per-byte** col file
    originale (identico), upload di un file non-PDF rifiutato (400),
    eliminazione; un token utente-app legge sia repository-formazione sia
    comunicati (200) ma non può caricarne uno (401, confine di ruolo).
- **Comunicati: niente titolo/descrizione, upload multiplo (2026-09-02,
  revisione lo stesso giorno del bullet precedente, prima ancora del test
  manuale dell'app) — POI REINTRODOTTI COME OPZIONALI, vedi bullet
  "Comunicati: titolo/descrizione opzionali" più sotto**: richiesta esplicita
  dell'utente — i comunicati reali
  dell'associazione sono già nominati con una propria convenzione
  (`AAAAMMGG_NUMERO_...`, il numero progressivo si azzera ogni anno),
  compilare anche un titolo ad ogni caricamento sarebbe stato un campo in
  più senza reale valore aggiunto. **Il nome del file stesso è ciò che
  l'app mostra** (e ciò che serve per il raggruppamento per mese, vedi
  bullet successivo sul tool Flutter).
  - Colonne `titolo`/`descrizione` tolte dalla tabella `comunicati` via
    `ALTER TABLE ... DROP COLUMN IF EXISTS` (mai arrivate in produzione,
    solo su istanze di sviluppo — stesso idioma "niente sistema di
    migrazioni qui" già in uso per `ospedali.regione`).
  - **`POST /api/comunicati` accetta più file in un solo upload** (stesso
    campo multipart `file` ripetuto, `r.MultipartForm.File["file"]` in Go
    restituisce tutti gli allegati con quel nome): richiesta esplicita, per
    caricare in un colpo solo tutti i PDF di un mese invece che uno alla
    volta. Risposta `{creati, scartati}` — stesso pattern già in uso per gli
    import massivi di ospedali/materiali/fogli: un file non-PDF nel gruppo
    viene scartato e contato, non blocca gli altri. `maxComunicatoBytes`
    salito a 50 MiB (era 20): il tetto ora è sul totale della richiesta, non
    per singolo file.
  - Pagina admin: form ridotto al solo file (`<input type=file multiple>`),
    tabella con "Nome file" al posto di "Titolo"/"Descrizione".
  - Lato Flutter (`archivio_comunicati_screen.dart`, `utils/comunicati.dart`):
    nessun impatto sul raggruppamento per mese, che già usava il nome file e
    mai `titolo`; solo `_ComunicatoCard` aggiornata a mostrare `fileName`
    come titolo della card invece di un campo `titolo` mai esistito lì.
- **Login utente-app lato client, sblocca Repository formazione
  (2026-09-02)**: terzo commit della funzionalità, primo a toccare l'app
  Flutter — i due bullet precedenti erano solo backend.
  - **`AccountProvider`** (`providers/app_provider.dart`): stesso motivo di
    `ToolsProvider`/`NavigazioneProvider` (Impostazioni e il tool aperto
    restano entrambe montate nell'`IndexedStack`, un login/logout/cambio
    password fatto in un punto deve riflettersi subito nell'altro).
    `carica()` ripristina la sessione da SharedPreferences all'avvio,
    chiamata da `AppNavigator.initState` insieme ad `AnagraficheProvider`/
    `ToolsProvider`. Token/username/`deveCambiarePassword` **non vanno nel
    backup** (`kPrefAccountToken`/`kPrefAccountUsername`/
    `kPrefAccountDeveCambiarePassword` in `prefs_keys.dart`, `db/backup.dart`
    non li tocca): stato di sessione locale al device, come
    `kPrefTutorialCompletato` — un JWT dentro un backup esportabile sarebbe
    anche un problema di sicurezza, non solo una preferenza da ripristinare
    altrove.
  - **`AccessoRichiesto`** (`widgets/accesso_richiesto.dart`): avvolge il
    contenuto di un tool riservato, nessuno Scaffold/AppBar propri (li mette
    già la schermata chiamante) — mostra `LoginForm` se non autenticati,
    `CambiaPasswordForm(forzato: true)` se `deveCambiarePassword`, altrimenti
    il `builder(context, token)` del tool. `LoginForm` è pubblico e condiviso
    con la sezione Account di Impostazioni (stesso campo, stesso
    comportamento, non duplicato).
  - **`CambiaPasswordForm`/`CambiaPasswordScreen`**
    (`screens/shared/cambia_password_screen.dart`): stesso pattern
    contenuto-condiviso-in-due-contesti di `note_editor_screen.dart` — il
    form (`CambiaPasswordForm`) è riusato inline da `AccessoRichiesto` (caso
    forzato, niente Scaffold) e dentro `CambiaPasswordScreen` (caso
    volontario da Impostazioni, Scaffold+AppBar+back, pop con snackbar a
    fine cambio). Verifica sempre la password attuale lato server
    (`PUT /api/utenti/password`), anche nel caso forzato: nessuna
    scorciatoia solo perché il token è appena stato emesso. Caso forzato:
    niente pulsante indietro, solo "Esci" come via di fuga (mai un vicolo
    cieco per chi non vuole cambiarla subito) — nessuna navigazione
    esplicita al successo, `AccountProvider.cambiaPassword()` azzera
    `deveCambiarePassword` e notifica, `AccessoRichiesto` passa da solo al
    contenuto vero.
  - **401 → logout automatico**: `BackendApiUnauthorized extends
    BackendApiException` (nuova, `backend_api.dart`, lanciata da
    `_lanciaErrore` sullo status 401) invece del generico
    `BackendApiException` — i chiamanti delle rotte autenticate
    (`_RepositoryFormazioneContenuto`, e `_ArchivioComunicatiContenuto` una
    volta arrivata, vedi bullet dedicato più sotto)
    la intercettano per chiamare `AccountProvider.logout()` invece di
    mostrare un errore con un "Riprova" destinato a fallire per sempre finché
    non si rifà login.
  - **`getRepositoryFormazione` ora richiede `token`** (era pubblica):
    `RepositoryFormazioneScreen` avvolta in `AccessoRichiesto`, estratto il
    contenuto vero in `_RepositoryFormazioneContenuto` (stessa logica di
    prima, solo parametrizzata sul token).
  - **Sezione "Account" in Impostazioni** (`_SezioneAccount`, stesso pattern
    collassato-di-default di `_SezioneBackendCondiviso`): da sloggato
    riusa `LoginForm`, da loggato mostra "Accesso effettuato come
    {username}" + "Cambia password" (`Navigator.push` su
    `CambiaPasswordScreen`) + "Esci".
  - **Test**: `test/utils/backend_api_test.dart` esteso con `loginUtente`,
    `cambiaPassword`, `getComunicati`, `getComunicatoFile` (header
    `Authorization` verificato su ognuna) e un caso 401 →
    `BackendApiUnauthorized` per `getRepositoryFormazione`/`loginUtente`.
    `flutter analyze` pulito, `flutter test` verde (155/155).
  - **Due bug trovati dal test manuale dell'utente** (non da `analyze`/
    `test`, entrambi richiedevano l'app vera):
    1. **`_SezioneAccount` non controllava `deveCambiarePassword`**: un
       login fatto da Impostazioni → Account (invece che aprendo
       direttamente un tool riservato, l'unico percorso testato a mente
       durante lo sviluppo) mostrava subito "Accesso effettuato come..."
       saltando il cambio password obbligatorio — `AccessoRichiesto` aveva
       il controllo, questa sezione no. Corretto allineando la stessa
       cascata di condizioni (`!caricato` → `!loggedIn` → `deveCambiarePassword`
       → stato loggato) in entrambi i punti.
    2. **CORS del backend senza `PUT` in `Access-Control-Allow-Methods`**
       (`httputil.go`, bug preesistente): il cambio password (`PUT
       /api/utenti/password`) falliva silenziosamente su Flutter web con un
       errore di rete generico — il browser blocca la richiesta reale già
       in fase di preflight se il metodo non è nell'elenco dichiarato.
       Colpiva già `PUT /api/ospedali/:id`/`PUT /api/materiali/:id`, mai
       notato prima perché mai esercitati da un client web reale. `curl`
       non lo intercetta (CORS è imposto dal browser, non dal server): per
       questo era passato inosservato in tutta la verifica end-to-end fatta
       finora via `curl`, lezione aggiunta alla lista di cose che una
       verifica solo-backend non copre.
- **Tool "Archivio comunicati" lato client (2026-09-03)**: quarto commit
  della funzionalità "contenuti riservati" — dà finalmente un'interfaccia
  nell'app al secondo contenuto riservato (dopo Repository formazione),
  chiudendo i riferimenti "quando arriva" lasciati nei bullet precedenti.
  - **`ArchivioComunicatiScreen`** (`screens/tools/archivio_comunicati_screen.dart`):
    stesso pattern di `RepositoryFormazioneScreen` — avvolta in
    `AccessoRichiesto`, contenuto vero estratto in
    `_ArchivioComunicatiContenuto` (parametrizzato sul token). Nessuna cache
    locale (a differenza del Piano turni): sempre online, i comunicati
    cambiano raramente e non giustificano la complessità di una cache.
    `RefreshIndicator` anche a lista vuota (serve comunque una `ListView`
    scrollabile perché il pull-to-refresh funzioni).
  - **`utils/comunicati.dart`**: Dart puro (niente import Flutter, come
    `piano_mensile.dart`/`geocoding_api.dart`), testato in
    `comunicati_test.dart`. `dataDaNomeFile` legge la data dai primi 8
    caratteri del nome file (convenzione reale dell'associazione,
    "AAAAMMGG_NUMERO_..."), `dataComunicato` ricade su `createdAt` se il
    nome non la rispetta (mai perdere un comunicato dal raggruppamento solo
    perché caricato senza rinominarlo), `raggruppaPerMese` ordina e
    raggruppa per "Mese Anno" — stessa filosofia "niente package" del
    raggruppamento per regione di Lista ospedali.
  - **Voce nel catalogo tool** (`kToolArchivioComunicati` in
    `tools_config.dart`, mappa id→schermata in `tools_screen.dart`), attiva
    di default come gli altri.
  - **`apriFileBinarioPiattaforma`/`salvaFileBinarioPiattaforma`** aggiunte
    a `backup_file_io.dart`/`backup_file_web.dart`: varianti binarie
    (`Uint8List`) delle funzioni testuali già esistenti per l'export/import
    del backup JSON, usate per aprire/scaricare il PDF di un comunicato.
    `apriFileBinarioPiattaforma` prende un `Future<Uint8List> Function()`
    invece di bytes già pronti apposta per la variante web (vedi i commenti
    lì): la finestra va aperta PRIMA di attendere il download, altrimenti il
    browser la blocca come popup non richiesto.
  - **Apertura PDF su Android — bug trovato dal test manuale dell'utente,
    corretto con `open_filex`**: bullet dedicato subito sotto.
- **Apertura PDF comunicati su Android: `open_filex` al posto della share
  sheet diretta (2026-09-03, bug trovato dal test manuale dell'utente)**:
  la prima versione di `apriFileBinarioPiattaforma` (bullet precedente)
  ripiegava su mobile direttamente sulla condivisione (`SharePlus.share`,
  `ACTION_SEND`), nell'assunzione che tra le app elencate comparissero
  anche i lettori PDF. Sbagliato: `ACTION_SEND` è per le app di sola
  CONDIVISIONE (chat, bluetooth, cloud...), molti lettori PDF si
  registrano solo per `ACTION_VIEW` e non comparivano affatto — tap su
  "Visualizza" mostrava una share sheet senza nessun modo reale di vedere
  il PDF, non un semplice "tap in più" come inizialmente descritto.
  Corretto con il package `open_filex`: genera da solo un `content://` via
  un `FileProvider` (dichiarato nel suo `AndroidManifest.xml`, incluso in
  merge senza alcuna configurazione manuale in questo repo) e lancia un
  vero `ACTION_VIEW`, mostrando solo le app che sanno aprire un PDF. La
  share sheet resta un ripiego per `ResultType.noAppToOpen`/errori (nessun
  lettore PDF installato sul device) — meglio poter comunque inoltrare il
  file altrove che un vicolo cieco. Su desktop nessun cambiamento
  (`url_launcher`/`Uri.file` continua a funzionare); su iOS/web
  `open_filex` non è nemmeno raggiunto (`isMobile` è già false sul web, e
  il progetto non ha target iOS).
- **Tool Tessere (2026-11-24, DB v20)**: richiesta esplicita, un posto dove
  tenere le tessere a codice a barre/QR e mostrarle al lettore senza la
  tessera fisica. Nuovo tool nel catalogo (`kToolTessere`), tabella `tessere`
  solo locale (no backend), inclusa nel backup JSON.
  - **Niente NFC**: la richiesta iniziale comprendeva anche le carte NFC
    (leggerle ed emularle). Verificato su un telefono reale via `adb logcat`
    (dumpsys nfc + lettura di una carta): la carta di prova è una **MIFARE
    Classic 1K**, che il chip NFC del telefono **non può emulare** (protezione
    proprietaria, non ISO-DEP, e l'UID in emulazione è casuale). Scartata
    l'NFC, il tool fa solo codici a barre/QR.
  - **`barcode_widget`** disegna il codice (Dart puro, tutti i target).
    **`mobile_scanner`** scansiona dalla fotocamera: esiste solo su
    Android/iOS e web, quindi il pulsante Scansiona compare solo lì
    (`isMobile || kIsWeb`, come add_2_calendar); sul desktop il codice si
    digita. Permesso `CAMERA` nel manifest, fotocamera `required="false"`
    così l'app resta installabile su device senza.
  - **Tipi disegnabili** (`utils/tessere_tipi.dart`, Dart puro e testato):
    Code 128 (default, accetta qualsiasi testo), EAN-13, EAN-8 (solo cifre di
    lunghezza fissa) e QR. La scansione mappa la simbologia letta su questi
    (i 1D lineari → Code 128); una simbologia fuori elenco lascia il tipo
    scelto a mano. `valoreValidoPerTipo` blocca al salvataggio un valore
    incompatibile col tipo; in visualizzazione un codice comunque non
    disegnabile (es. da un backup più nuovo) ricade sull'`errorBuilder` di
    `BarcodeWidget` invece di far saltare la schermata.
  - **`screen_brightness`** alza la luminosità al massimo nella schermata di
    visualizzazione (fondo bianco) e la ripristina all'uscita, per far leggere
    il codice da uno scanner; in try/catch perché non supportata ovunque (es.
    web). Nota: uno scanner laser a volte non legge da schermo, quelli a
    immagine sì.
- **`usesCleartextTraffic` SOLO nel manifest di debug (2026-09-03)**:
  necessario per testare l'app su un telefono reale contro un backend
  fatto girare in locale sul PC di sviluppo (`docker compose`/
  `podman-compose up --build` in `backend/`, raggiunto dal telefono via
  `adb reverse tcp:PORT tcp:PORT` sullo stesso cavo USB) — dalle API 28+
  Android blocca di default il traffico HTTP in chiaro, e senza
  quest'eccezione ogni chiamata a `http://localhost:PORT` falliva con un
  errore di rete generico, anche a backend perfettamente funzionante.
  Aggiunto in `android/app/src/debug/AndroidManifest.xml` (che già
  dichiara l'`INTERNET` per l'hot reload, vedi bullet dedicato più sopra),
  MAI nel manifest principale/release: la build di produzione resta
  solo-HTTPS. Stesso schema "eccezione locale al manifest di debug" già
  in uso per l'`INTERNET` di sviluppo.
- **Comunicati: titolo/descrizione opzionali, modificabili da pagina admin
  (2026-09-03)**: revisione della decisione "niente titolo/descrizione"
  sopra — richiesta esplicita dell'utente dopo aver visto il tool in
  funzione: il nome file resta il default (i comunicati reali sono già
  nominati con la convenzione propria dell'associazione), ma un titolo
  leggibile aiuta per i comunicati che lo meritano. Dato che l'upload resta
  multiplo (più PDF in un colpo solo), un titolo per file al momento del
  caricamento non avrebbe un'interfaccia sensata (quale titolo per quale
  file, su N file insieme?) — scelto invece un flusso in due tempi: upload
  senza titolo/descrizione come prima, poi un pulsante "Modifica" per riga
  per aggiungerli solo quando servono.
  - **Schema**: `ALTER TABLE comunicati ADD COLUMN IF NOT EXISTS titolo/
    descrizione TEXT` (entrambe nullable) — stesso idioma "niente sistema
    di migrazioni qui" già in uso per `ospedali.regione`, stavolta
    applicato al contrario (ri-aggiunta di colonne tolte lo stesso giorno):
    idempotente sia che la colonna sia già assente sia già presente da un
    avvio precedente.
  - **`PUT /api/comunicati/{id}`** (`authMiddleware`, solo admin): aggiorna
    SOLO titolo/descrizione, mai il file — per sostituirlo si elimina e si
    ricarica, nessun caso d'uso reale per un endpoint dedicato. Stesso
    pattern di `updateOspedale`/`PUT /api/ospedali/{id}` (`pgx.ErrNoRows` →
    404). `POST /api/comunicati` (upload) resta invariato, titolo/
    descrizione restano `NULL` alla creazione.
  - **Pagina admin**: colonna "Titolo" in tabella, pulsante "Modifica" per
    riga che apre un'edit INLINE nella riga stessa (colspan sull'intera
    larghezza, due input Titolo/Descrizione + Salva/Annulla) invece di un
    form separato — solo due campi opzionali, un form a parte sarebbe stato
    sproporzionato (a differenza del form di modifica ospedali, che
    riguarda molti più campi). Stringa vuota normalizzata a `null` lato JS
    (`.value.trim() || null`, stesso pattern già in uso per via/città/
    regione degli ospedali) prima di inviarla: permette di svuotare un
    campo già compilato, l'app poi ricade sul nome file.
  - **Lato Flutter**: `_ComunicatoCard` non usa più `ListTile` (pensato per
    un numero fisso di righe) ma un `Row`/`Column` libero, per un contenuto
    ad altezza variabile (nome file in più se c'è un titolo, descrizione in
    più se compilata) — quando titolo/descrizione sono assenti la card
    torna esattamente al comportamento originale (nome file come titolo,
    nessuna riga in più). Titolo/descrizione arrivano dal backend come
    `Map<String, dynamic>` già decodificato (`getComunicati` fa puro
    pass-through JSON, nessuna modifica necessaria lì) — nessuna UI di
    modifica nell'app: la gestione resta SOLO della pagina admin, stesso
    confine già stabilito per la creazione/eliminazione degli utenti-app e
    dei comunicati stessi.
  - **Verificato end-to-end** (Podman + `go run .`/container ricostruito +
    `curl`): imposta titolo+descrizione, svuota solo il titolo lasciando la
    descrizione, `PUT` su id inesistente (404), `PUT` senza token (401).
- **Restyling della pagina admin (2026-09-03)**: richiesta esplicita
  dell'utente, solo aspetto — stessa struttura/funzionalità di sempre
  (stessi tab, stessi form, stesse azioni), nessuna modifica allo `<script>`
  (verificato confrontando la lunghezza esatta del sorgente JS prima/dopo
  ogni modifica: invariata, a conferma che l'unico file toccato dal punto di
  vista funzionale è il CSS + poche aggiunte statiche innocue).
  - **Design token in `:root`** (colori, radius, ombre) invece di valori
    sparsi: `--accent` resta `#e94560`, lo stesso `kPrimary` di
    `lib/utils/theme.dart` — la pagina admin non è un progetto grafico a
    parte, condivide l'identità visiva dell'app.
  - **Aggiunte statiche sicure** (nessun `id`/`onclick`/`data-*` toccato,
    solo testo/markup puramente decorativo): icone emoji nei tab (🏥 📅 📦
    🔑 👤 📣 🎓), un piccolo logo "AT" nella schermata di login, favicon SVG
    inline, `<meta name="theme-color">`.
  - **Tabelle non più forzate a una riga sola: bug di scroll orizzontale
    trovato dall'utente**, presente anche su schermi larghi (non solo
    mobile) — `white-space: nowrap` su ogni cella (scelta originale)
    costringeva contenuti lunghi (Via, nome file...) su una riga sola,
    allargando l'intera tabella oltre il contenitore. Corretto con
    `white-space: normal` + `overflow-wrap: anywhere`: il testo va a capo,
    `table-layout: auto` (default) distribuisce lo spazio in base al
    contenuto (Lat/Lng restano stretti, Via/Nome più larghi) invece di dover
    ospitare ogni cella su una riga. `.wrap` da 860px a 1180px, per dare più
    respiro alle tabelle più larghe (Ospedali, 7 colonne) su schermi grandi.
  - **`.table-scroll` resta** (overflow-x auto) come ultima rete di
    sicurezza per viewport davvero stretti (mobile): un tavolo a 7 colonne
    su 380px di larghezza avrà comunque bisogno di un minimo di scroll,
    inerente al numero di colonne, non risolvibile senza nascondere colonne
    (fuori scope per un restyling "solo aspetto").
- **Backup/ripristino completo del backend, con un click (2026-09-03)**:
  richiesta esplicita dell'utente — ospedali/fogli/materiali avevano già
  l'export/import a parte (2026-07-20) ma comunicati/utenti-app/formazione
  ne erano rimasti privi, un vero disaster-recovery deve coprire tutto il
  backend, non solo l'anagrafica leggera, con un solo file invece di sei
  azioni separate.
  - **Formato: uno ZIP, non un unico JSON con i PDF in base64 — correzione
    suggerita dall'utente sulla prima versione**: `data.json` (solo
    metadati, mai i byte del PDF) + un file `comunicati/<id>.pdf` per
    comunicato. Il base64 gonfia i byte del PDF di ~33% e produce un unico
    blob JSON enorme da tenere tutto in memoria; uno zip (che comprime
    anche il testo di `data.json`) è il formato naturale per un mix di
    testo e binari — sul backup di prova (44 comunicati, ~9,2 MB di PDF
    reali) il file è passato da 12,5 MB (JSON+base64) a 9,0 MB (zip),
    oltre a essere ispezionabile file per file senza decodificare nulla.
    Nessuna dipendenza nuova: `archive/zip` è nella libreria standard di Go.
  - **`backend/backup.go`** (nuovo file): `costruisciBackup` legge TUTTE le
    tabelle (PDF inclusi, in memoria) in un colpo solo — un vero snapshot
    coerente (stesso momento per ogni sezione) — **prima** di scrivere
    qualunque byte sulla risposta HTTP, così un errore di query può ancora
    tradursi in un 500 pulito; `scriviBackupZip` fa poi la sola scrittura
    dello zip (raramente fallisce, e a quel punto comunque non si potrebbe
    più cambiare lo status). Assembla ospedali/fogli/materiali (riusando
    gli stessi tipi `*Input` degli import per-categoria già esistenti), il
    link di formazione, gli utenti-app **con l'hash bcrypt della password**
    (mai esposto da `GET /api/utenti`, che alimenta la tabella della pagina
    admin — sicuro da includere qui perché l'endpoint di backup è protetto
    come tutti gli altri e un hash bcrypt non permette di risalire alla
    password in chiaro) e i comunicati **con il PDF** (voci separate dello
    zip). Due nuove funzioni "ConHash"/"ConFile" in `utenti_app.go`/
    `comunicati.go` (mai raggiunte da un endpoint pubblico, solo dal
    backup) invece di appesantire le viste normali (`UtenteAppInfo`/
    `ComunicatoMeta`) che alimentano le tabelle della pagina admin —
    `ComunicatoBackup` lì non ha più tag JSON: da quando i PDF vivono come
    voci dello zip invece che in base64 dentro il JSON, questo struct è
    solo il tipo di trasporto interno tra la query DB e le voci dello zip,
    mai serializzato direttamente (la sua metà "metadati" per `data.json` è
    `ComunicatoBackupMeta`, in `backup.go`).
  - **`ripristinaBackup` è un upsert per sezione, MAI distruttivo** — stessa
    filosofia "niente cancellazioni automatiche" di `upsertOspedali`/
    `upsertFogli`/`upsertMateriali`: un dato non presente nel file
    semplicemente non viene toccato, non rimosso. Legge lo zip caricato con
    `archive/zip.NewReader` (vuole un `io.ReaderAt`, quindi il corpo della
    richiesta va comunque bufferizzato tutto in `[]byte` prima — inevitabile
    per un formato zip, l'indice delle voci sta in fondo al file), smista le
    voci per nome (`data.json` → metadati, `comunicati/<id>.pdf` → mappa
    id→byte) e passa tutto agli stessi upsert. Comunicati ripristinati per
    **`id`** (non per nome file, senza vincolo di unicità reale) — preserva
    gli stessi id del backup, utile per un ripristino identico su un'altra
    istanza; una voce `data.json` senza il corrispondente `.pdf` nello zip
    produce un comunicato scartato (stessa validazione "%PDF" già in uso
    per l'upload normale, su `FileData` nil non la supera). Utenti-app:
    l'hash si scrive così com'è, **mai ri-hashato** (ri-hasharlo lo
    renderebbe inutilizzabile per il login). `errBackupNonValido` (sentinel,
    stesso ruolo di `errPasswordAttualeErrata`) distingue "il file non è
    uno zip riconoscibile" (400) da un vero errore interno (500). Le sei
    sezioni hanno ciascuna la propria transazione (nessuna transazione
    unica per l'intero ripristino): un errore in una sola sezione non fa
    perdere quelle già applicate con successo.
  - **`GET/POST /api/admin/backup`/`restore`** (`authMiddleware`, solo
    admin): il download stesso è "sola lettura" ma protetto comunque,
    espone hash password e PDF riservati; `Content-Type: application/zip` +
    `Content-Disposition` con nome file datato (`mime.FormatMediaType`,
    stesso idioma di `getComunicatoFile`). `maxBackupBytes` (100 MiB, in
    `httputil.go`) più ampio degli altri import — un archivio con tutti i
    PDF dei comunicati.
  - **Pagina admin**: nuovo tab "🗄️ Backup" con due card — "Scarica backup
    completo" (`fetch` + `response.blob()` + `<a download>`, stesso pattern
    già in uso per `scaricaComunicato`, non più `scaricaJson`) e "Ripristina
    da backup" (upload file inoltrato come byte grezzi — niente
    `file.text()`/JSON, il `File` va bene così com'è come body di `fetch` —
    con un riepilogo per sezione invece di un totale unico, vedi
    `testoRiepilogoRipristino`) con una `confirm()` esplicita prima di
    procedere — a differenza degli import per-categoria (righe di testo
    brevi, errore facile da correggere) qui il file include anche account e
    PDF, un ripristino sbagliato non è banale da annullare senza un backup
    precedente sottomano.
  - **Verificato end-to-end** (Podman + container ricostruito + `curl` +
    `python3 -c zipfile`): struttura dello zip scaricato (`data.json` senza
    alcun campo PDF, una voce `comunicati/<id>.pdf` per comunicato, byte
    che iniziano per `%PDF`), download (401 senza token, 200 con token, 9,0
    MB con 44 comunicati di prova), ripristino roundtrip dello stesso file
    scaricato (tutto "aggiornati", zero duplicati — riverificato il
    conteggio comunicati invariato dopo), ripristino con un ospedale nuovo
    (conta "creati"), corpo che non è uno zip valido (400 con messaggio
    esplicito invece di un crash).
- **Sito non indicizzato dai motori di ricerca (2026-09-03)**: richiesta
  esplicita dell'utente — è uno strumento interno dell'associazione, non ha
  senso comparire in una ricerca Google. Tre livelli ridondanti (un motore
  che ignorasse uno dei tre legge comunque gli altri):
  - **`web/robots.txt`** (nuovo, `Disallow: /` per tutti gli user agent):
    copiato in `build/web/` da `flutter build web` come ogni altro file di
    `web/`, servito da nginx alla radice senza configurazione aggiuntiva.
  - **`<meta name="robots" content="noindex, nofollow">`** sia in
    `web/index.html` (l'app) sia in `backend/public/admin/index.html` (la
    pagina admin, il caso più sensibile da tenere fuori dall'indice).
  - **Header `X-Robots-Tag: noindex, nofollow` in `nginx.conf`**, a livello
    di `server` (dal 2026-12-10 solo lì: `add_header_inherit merge` lo fa
    valere in tutti i location) (eredita su `/api/` e `/admin/`, che non hanno un
    `add_header` proprio) e ripetuto esplicitamente in `location /` (che ne
    ha già uno per `Cache-Control`: un `location` con almeno un `add_header`
    proprio smette di ereditare quelli del blocco padre, vanno ripetuti
    tutti lì — insidia nota di nginx). `always`: presente anche sulle
    risposte di errore (4xx/5xx), non solo 2xx/3xx. Verificato con
    `nginx -t` (sintassi) e un container nginx:alpine locale con questa
    config: header presente su `/` e su `/api/health` (anche con un 502,
    backend non raggiungibile in quel test), `robots.txt` servito con
    contenuto corretto.
- **`client_max_body_size 100m` in `nginx.conf` (2026-09-03, bug trovato dal
  test manuale dell'utente)**: `nginx.conf` non impostava questa direttiva,
  quindi nginx applicava il suo default (1 MiB) — troppo basso per l'upload
  multiplo di comunicati (fino a 50 MiB lato Go, `maxComunicatoBytes`) e per
  il ripristino da backup (fino a 100 MiB, `maxBackupBytes`). Nginx
  rifiutava la richiesta PRIMA che arrivasse al backend con un 413 Request
  Entity Too Large **in HTML**, che il JS della pagina admin (si aspetta
  sempre JSON dalle risposte) mostrava come errore illeggibile
  (`Unexpected token '<'... is not valid JSON`) — sintomo tipico di una
  pagina di errore HTML dove ci si aspettava JSON, capitava selezionando
  più file insieme in "Carica comunicati". 100m copre il limite più alto
  lato Go: i controlli veri restano quelli (`http.MaxBytesReader`), questo
  è solo il tetto di nginx, che va tenuto pari o superiore. Verificato con
  un container nginx:alpine locale: un body di 2 MiB (oltre il vecchio
  default di 1 MiB) ora passa nginx (arriva al proxy, 502 nel test solo
  perché senza un vero backend dietro — prima del fix sarebbe stato un 413
  a livello nginx, mai arrivato al proxy).
  - **Riguarda solo il nginx DENTRO il container** (questo file, incorporato
    nell'immagine): se davanti c'è anche un nginx separato sull'host (reverse
    proxy per TLS/dominio, non versionato in questo repo — caso reale
    dell'utente), va controllato ANCHE lì: un `client_max_body_size` assente
    o troppo basso in quella config applicherebbe lo stesso limite un
    livello più all'esterno, prima ancora di raggiungere il container.
- **Modalità chiara ("tema bianco"), Impostazioni → Aspetto (2026-09-07)**:
  fin qui l'app aveva un solo tema scuro fisso (`buildDarkTheme()` in
  `utils/theme.dart`, mai scelto dall'utente) — richiesta esplicita di poter
  passare a un tema chiaro.
  - **`TemaProvider`** (`providers/app_provider.dart`, stesso motivo di
    ToolsProvider/NavigazioneProvider), tre stati (`ModalitaTema.sistema`/
    `chiaro`/`scuro`), esposti come `ThemeMode` già pronto per `MaterialApp`
    (`ThemeMode.system`/`light`/`dark`). **Default `sistema`** (richiesta
    esplicita, rivista rispetto a una prima versione con default fisso
    `scuro`): a differenza di `locale` (fissato a `it` a prescindere dal
    device — l'app non ha mai seguito le impostazioni di sistema per la
    lingua), qui il tema segue il sistema operativo finché l'utente non
    forza esplicitamente chiaro o scuro da Impostazioni → Aspetto
    (`SegmentedButton` a tre voci, stesso pattern del selettore "Pagina
    principale" nella stessa schermata). **Riusa `kPrefModalitaChiara` come
    bool *nullable*** invece di una nuova chiave stringa a tre valori:
    assente = sistema, `true`/`false` = scelta esplicita chiara/scura —
    `setModalita(ModalitaTema.sistema)` fa `prefs.remove(...)` apposta,
    per tornare "assente" invece di scrivere un terzo valore sentinella.
    `carica()` è invocata da `AppNavigator.initState` come gli altri
    provider, ma essendo letta da un `Consumer<TemaProvider>` che avvolge
    l'intero `MaterialApp` in `main.dart` (non da un discendente), il tema
    si applica a tutta l'app non appena la preferenza è nota — nessun caso
    speciale nonostante `TemaProvider` sia "montato" più in basso
    nell'albero di `AppNavigator`: Provider notifica gli ascoltatori
    indipendentemente dalla posizione nel widget tree.
  - **`buildLightTheme()` in `utils/theme.dart`**, stessa struttura di
    `buildDarkTheme()` con una palette parallela (`kBackgroundLight`,
    `kSurfaceLight`, `kOnBackgroundLight`, `kCardBorderLight`) — `kPrimary`
    e i pulsanti restano identici sui due temi (identità del brand).
    `MaterialApp` dichiara sia `theme` (chiaro) sia `darkTheme` (scuro) e
    lascia che `themeMode` (da `TemaProvider`) scelga tra i due (incluso
    `ThemeMode.system`, che delega la scelta a Flutter/al sistema operativo),
    invece di un unico `ThemeData` ricostruito a mano — idiomatico Flutter.
  - **Refactor obbligato, non opzionale, di ~200 riferimenti a
    `Colors.white`/`white70`/`white54`/... sparsi in 27 file**: scritti
    quando l'app aveva un solo tema scuro fisso, sarebbero rimasti bianchi
    anche col tema chiaro attivo (testo bianco su sfondo bianco,
    illeggibile) — non introdurre la modalità chiara sarebbe stato peggio
    che non farlo. Introdotto `coloreTesto(BuildContext, [alpha])` in
    `utils/theme.dart` (`Theme.of(context).colorScheme.onSurface.
    withValues(alpha: ...)`): mappa 1:1 le vecchie sfumature
    `Colors.white`/`white70`/`54`/`38`/`24`/`12` restando coerente col tema
    attivo, invece di una nuova palette di colori "attenuati" scollegata
    dal resto del tema. Stessa sorte per i pochi riferimenti diretti a
    `kSurface`/`kCardBorder` fuori da `theme.dart` (dropdown, bordi):
    sostituiti con `Theme.of(context).colorScheme.surface`/`dividerColor`.
    Due default di widget non potevano restare `Colors.white` (i parametri
    default devono essere costanti di compilazione, un colore dipendente
    dal tema no): `NotaMarkdown.color` e `_Messaggio.iconaColore` (in
    `repository_formazione_screen.dart`) sono diventati `Color?` risolti a
    `coloreTesto(context)` dentro `build()`. In un paio di widget privi di
    un `context` ambientale (metodi di classi `StatelessWidget` senza
    `BuildContext` in scope, es. `_EquipaggioCard._righeAffiancate` in
    `turno_detail.dart`/`assistenza_detail.dart`) il `context` è stato
    aggiunto come parametro esplicito invece di rendere l'intera classe
    stateful solo per questo.
  - **Nella sezione preferenze del backup** (`kPrefModalitaChiara` in
    `db/backup.dart`, come le altre preferenze di Impostazioni): è una
    scelta di visualizzazione al pari di Navigazione/Tools attivi, non
    stato di sessione locale come account/tutorial.
  - **Test**: `test/providers/tema_provider_test.dart` (stesso pattern di
    `tutorial_provider_test.dart` — primo provider "semplice" senza test
    dedicato prima di questo). `flutter analyze` pulito, `flutter test`
    verde (175/175).
- **Cambio password dalla pagina admin, per entrambe le tabelle di utenti
  (2026-09-22)**: richiesta esplicita — sia "Utenti admin" sia "Utenti app"
  avevano solo crea/elenca/elimina, nessun modo di cambiare una password
  senza eliminare e ricreare l'account (perdendo lo username/storico per gli
  utenti app, e passando dal riavvio del server per l'admin — nessun altro
  modo di rientrare se restava un solo admin). Tocca solo `backend/`, nessun
  impatto sull'app Flutter.
  - **`changeUserPassword`** (`auth.go`) e **`resetPasswordUtenteApp`**
    (`utenti_app.go`): nuove funzioni, stesso stile hash bcrypt +
    `UPDATE ... WHERE username = $2` con `RowsAffected` come "trovato" già
    in uso per `deleteUser`/`deleteUtenteApp`. Nuove rotte
    `PUT /api/auth/users/{username}/password` e
    `PUT /api/utenti/{username}/password` (`authMiddleware`, solo admin in
    entrambi i casi — anche per resettare un utente app, coerente col
    confine "gestione solo dalla pagina admin" già stabilito per quella
    tabella), validazione minimo 8 caratteri come il cambio password
    self-service dell'app. `PUT /api/utenti/{username}/password` non collide
    con `PUT /api/utenti/password` (self-service esistente, `usernameAuthMiddleware`,
    richiede la password attuale): pattern con un numero diverso di segmenti,
    nessuna ambiguità nel routing di `net/http`.
  - **Nessuna verifica della password attuale in nessuno dei due nuovi
    endpoint**: è un reset amministrativo fatto da un admin già autenticato
    su questa pagina, stesso livello di fiducia già in uso per
    creare/eliminare un account (admin o utente app) da qui — a differenza
    di `cambiaPasswordUtenteApp` (self-service dall'app), che resta l'unico
    endpoint a richiedere la password attuale perché lì il chiamante è il
    proprietario dell'account, non un amministratore che agisce su di esso.
  - **Reset di un utente app rimette `deve_cambiare_password = true`**:
    stessa semantica della password provvisoria data alla creazione — un
    reset dall'admin è per definizione una password provvisoria nuova, non
    la scelta definitiva dell'utente. Questo bullet **rivede la decisione
    precedente** "niente modifica/reset da qui, si elimina e si ricrea" (vedi
    più sopra, 2026-09-02): un reset preserva lo username invece di
    ricrearlo da zero, l'unico motivo per preferire elimina+ricrea non
    reggeva più una volta che il reset è comunque protetto e semanticamente
    equivalente a una nuova password provvisoria.
  - **Pagina admin**: pulsante "Cambia password" per riga in entrambe le
    tabelle, apre un'edit INLINE nella riga stessa (colspan sull'intera
    larghezza, un solo campo password + Salva/Annulla) — stesso pattern già
    in uso per titolo/descrizione dei comunicati (`editingComunicatoId`),
    qui `editingUtenteUsername`/`editingUtenteAppUsername`. Per gli utenti
    app l'edit mostra anche una nota ("al prossimo accesso verrà chiesto di
    nuovo di cambiarla").
  - **Verificato end-to-end** (`go build`/`go vet` puliti, Podman + `go run .`
    + `curl`, stesso container Postgres di test già usato per le verifiche
    precedenti): cambio password admin (login con la vecchia rifiutato,
    login con la nuova accettato), validazione lunghezza minima (400),
    utente inesistente (404), nessun token (401); reset utente app (login
    con la password resettata ha `deveCambiarePassword: true`, la password
    precedente non funziona più), un token utente-app che prova a
    resettare se stesso o un altro viene rifiutato (401, confine di ruolo
    rispettato) — nessun click-through reale nel browser, come per le altre
    modifiche alla pagina admin (nessun modo di interagire con una GUI da
    qui), solo un controllo statico di bilanciamento parentesi/graffe sullo
    `<script>` (node non disponibile in questo ambiente).
- **Tag sui comunicati, filtro e ricerca per nome (2026-09-22)**: richiesta
  esplicita — Archivio comunicati aveva già titolo/descrizione opzionali ma
  nessun modo di categorizzare i PDF né di restringere l'elenco oltre allo
  scroll cronologico per mese.
  - **`comunicati.tags TEXT[] NOT NULL DEFAULT '{}'`** (`db.go`, stesso
    idioma "niente sistema di migrazioni, `ALTER TABLE ADD COLUMN IF NOT
    EXISTS`" già in uso per titolo/descrizione/regione): nessuna tabella/
    catalogo tag separato — i tag esistono solo come valori già in uso nei
    comunicati caricati, stessa filosofia "niente struttura per pochi dati"
    di regione/Lista ospedali. Stesso trattamento post-upload di titolo/
    descrizione: l'upload multiplo non li chiede (quale tag per quale file,
    su N file insieme?), si aggiungono dopo dal pulsante "Modifica" —
    `PUT /api/comunicati/{id}` ora accetta anche `tags` accanto a titolo/
    descrizione, `updateComunicato` in `comunicati.go`.
  - **`normalizzaTags` (Go, `comunicati.go`)**: trim, minuscolo, scarta
    vuoti, dedupe preservando l'ordine — sia per evitare che "Formazione"/
    "formazione" contino come due tag diversi ai fini del filtro (nessun
    catalogo con autocomplete qui, un free text va normalizzato per non
    accumulare varianti), sia perché la colonna è `NOT NULL`: un body senza
    `tags` decodifica a `nil` in Go, che andrebbe scritto come `NULL` e
    violerebbe il vincolo — `normalizzaTags(nil)` restituisce `[]string{}`.
    Usata anche da `upsertComunicatiConFile` (ripristino backup): un backup
    del formato precedente (senza il campo `tags`) si ripristina senza
    errori, semplicemente senza tag — stessa semantica "SET non COALESCE"
    già accettata per titolo/descrizione. `ComunicatoBackupMeta`/
    `ComunicatoBackup` estesi con `Tags []string`, incluso nel giro
    dati.json ↔ zip del backup completo.
  - **Nessun filtro lato server**: né un `GET /api/comunicati?tag=` né
    parametri di ricerca — l'elenco comunicati è già scaricato per intero
    sia dall'app (nessuna cache locale, "sempre online" per scelta, vedi
    bullet originale del tool) sia dalla pagina admin (`comunicatiCache`),
    quindi filtro/ricerca vivono client-side su una lista già in memoria,
    stessa scelta già fatta per la ricerca ospedali in Lista ospedali
    ("niente nuove chiamate API a ogni carattere digitato, la lista è
    piccola"). Aggiungere query params lato server per una lista di questa
    scala sarebbe complessità senza beneficio reale.
  - **`utils/comunicati.dart`**: tre funzioni pure nuove (Dart puro, come
    il resto del file, testate senza montare un widget) — `tagsDi` (estrae
    la lista tag di un comunicato, mai null anche con un campo assente o di
    tipo inatteso: `whereType<String>` scarta silenziosamente elementi non
    stringa), `tuttiTag` (tag distinti su tutta la lista, alfabetici, per
    costruire i chip di filtro), `filtraComunicati` (ricerca su nome file O
    titolo, filtro tag con semantica **OR** — un comunicato passa se ha
    ALMENO UNO dei tag selezionati, non tutti: con più tag scelti si vuole
    allargare i risultati, non restringerli a chi li ha tutti insieme —
    ricerca e tag tra loro in AND).
  - **`ArchivioComunicatiScreen`**: campo di ricerca sotto l'AppBar (stesso
    pattern "TextField persistente con prefisso lente e suffisso 'x' per
    pulire" già in uso in Lista ospedali, non il toggle icona-ricerca di
    Turni/Assistenze: qui non c'è altro nell'AppBar da preservare) e, sotto,
    una riga di `FilterChip` per tag — **calcolati sull'intero elenco
    scaricato, non su quello già filtrato**: altrimenti selezionare un tag
    farebbe sparire gli altri chip che non co-occorrono con quello scelto,
    impedendo di allargare la selezione senza prima deselezionarla tutta. I
    chip compaiono solo se esiste almeno un comunicato taggato (niente riga
    vuota finché l'admin non ha ancora usato i tag). Stato di sola
    visualizzazione della sessione (`TextEditingController` + `Set<String>`
    nel widget), non persistito: la lista è già tutta in memoria e cambia
    raramente, a differenza del Piano turni qui non serve ricordare l'ultimo
    filtro tra i riavvii. `_ComunicatoCard` mostra i tag come piccoli `Chip`
    sotto la descrizione, stesso accento `kPrimary` dei chip di filtro.
    **Riga dei chip: una sola riga scorrevole in orizzontale**
    (`SingleChildScrollView(scrollDirection: Axis.horizontal)` attorno a un
    `Row`, nessun `Wrap`) — richiesta rivista due volte dall'utente durante
    il test manuale: prima "massimo due righe, poi si scorre" (bocciata: si
    comportava da una riga sola sul suo device reale), poi la semplificazione
    finale "fai una riga sola". Il primo tentativo a due righe usava un
    `SizedBox` di altezza fissa indovinata (`Wrap(direction: Axis.vertical)`
    dentro un'altezza in pixel scritta a mano) — funzionava nel browser di
    test ma non sul device dell'utente, perché lì un `FilterChip` senza
    `materialTapTargetSize`/`visualDensity` espliciti prende l'altezza
    minima del touch target Material (48dp, diversa dal rendering headless
    usato per verificare), quindi nell'altezza scritta a mano ne entrava
    solo uno per "colonna" invece di due. Un secondo tentativo (colonne di 2
    chip con `Column`/dimensionamento naturale, niente altezza scritta a
    mano) risolveva il problema alla radice ma non è stato verificato sul
    device dell'utente prima della richiesta di semplificare: a quel punto
    l'utente ha preferito la riga singola, più semplice e senza alcun
    numero "indovinato" da nessuna parte — `Row` dentro
    `SingleChildScrollView` si dimensiona sempre sull'altezza naturale del
    suo contenuto, qualunque essa sia sulla piattaforma.
  - **Pagina admin**: colonna "Tag" in tabella (tra Titolo e Dimensione,
    colspan aggiornato da 5 a 6) e un campo "Tag (separati da virgola)"
    nell'edit inline, accanto a titolo/descrizione — `tagsDaTesto` (JS)
    applica la stessa normalizzazione lato client (minuscolo, trim, dedupe)
    di `normalizzaTags` lato Go, solo per mostrare subito in tabella il
    risultato pulito senza aspettare la risposta del server; il server
    normalizza comunque anche lui, non ci si affida al client.
  - **Test**: `test/utils/comunicati_test.dart` esteso con `tagsDi`/
    `tuttiTag`/`filtraComunicati` (33 nuovi test in totale nel file, inclusi
    i casi limite: campo tag assente o di tipo sbagliato, elementi non
    stringa nella lista, filtro tag che esclude i comunicati senza tag,
    ricerca+tag insieme in AND). `flutter analyze` pulito, `flutter test`
    verde (187/187).
  - **Verificato via `curl`** (`go build`/`go vet` puliti, stesso container
    Postgres di test): upload → `tags: []` di default (mai `null`, la
    colonna è `NOT NULL`); `PUT` con tag misti maiuscolo/spazi/duplicati →
    normalizzati e deduplicati; `PUT` senza il campo `tags` nel body → azzera
    a `[]` senza errore (conferma che `normalizzaTags(nil)` evita la
    violazione `NOT NULL`); lettura con token utente-app (`contentAuthMiddleware`)
    vede gli stessi tag; backup completo include `tags` in `data.json`;
    ripristino dallo stesso zip è un no-op idempotente (0 creati, tutti
    aggiornati, 0 scartati); ripristino da un backup PRIVO del campo `tags`
    (formato pre-esistente simulato togliendolo dal JSON) non fallisce.
  - **`flutter run -d web-server` (debug/DDC) non renderizza in headless
    Chromium in questo ambiente**: schermata bianca oltre 10 minuti,
    renderer quasi a riposo dopo il caricamento di tutti i moduli DDC
    (1003 script) — compilazione/valutazione DDC lato client evidentemente
    troppo pesante per questo container (non riprodotto da un utente che
    lancia `flutter run -d chrome` su una macchina normale). Aggirato con
    **`flutter build web --release`** (compila in ~35s, bundle dart2js
    singolo invece di 1003 moduli DDC) servito da un `python3 -m
    http.server` locale — questo sì renderizza. Nessun tool browser
    disponibile nell'ambiente (niente `chromium-cli`, niente MCP browser):
    verificato con Chromium headless pilotato via `puppeteer-core`
    (installato al volo con `npm install puppeteer-core --no-save`,
    nessuna nuova dipendenza del progetto), click per coordinate sui
    widget Flutter (CanvasKit disegna su `<canvas>`, non espone un DOM
    interrogabile) contro la pagina admin per selettori CSS reali (HTML
    vanilla). **Verificato visivamente entrambi i lati**: nell'app,
    Impostazioni → Backend condiviso puntato a `localhost:3099`, login
    Tools → Archivio comunicati con un account utente-app di prova →
    campo di ricerca e chip tag "formazione"/"sicurezza" presenti, ricerca
    per "prova" filtra la lista da più mesi a una sola card, il chip
    "sicurezza" si seleziona/deseleziona con lo stato visivo atteso
    (checkmark + colore) e la card mostra gli stessi tag come pillole;
    nella pagina admin, colonna "Tag" popolata in tabella, "Modifica" apre
    l'edit inline con "formazione, sicurezza" precompilato, un salvataggio
    con tag misti maiuscolo/spazi ("Formazione, Sicurezza, assemblea ")
    torna in tabella già normalizzato ("formazione, sicurezza, assemblea")
    — stesso comportamento già confermato via `curl`, qui confermato anche
    dall'interfaccia reale. Dati di prova poi ripuliti (tag rimessi a
    "formazione, sicurezza"), processi di test (Chromium, http.server,
    `flutter run` rimasto appeso in debug) terminati a fine verifica.
- **Tutorial di navigazione riscritto come guida sequenziale al primo avvio
  (2026-09-24)**: richiesta esplicita dell'utente — il tutorial precedente
  (bullet sopra) era "un passo per ogni tab visibile", generico; la nuova
  versione segue un ordine di contenuti deciso dall'utente, non più legato
  1:1 alle tab, con un passo interattivo in più.
  - **Nuovo primo passo: chiede il cognome (o nome)** prima ancora di
    mostrare qualunque tab, per segnalare da subito i propri turni nel
    calendario del Piano turni — non introduce un concetto nuovo, è solo un
    accesso più immediato alla ricerca volontario già esistente (stessa
    preferenza `kPrefPianoTurniUltimaRicerca` scritta da
    `_RicercaVolontarioScreen`, vedi bullet originale del tool): un cognome
    vuoto (campo saltato) non scrive nulla, stessa semantica "vuoto = non
    impostato" già in uso per quella preferenza.
  - **`TutorialStep.area` ora nullable + nuovo campo `onConfermaTesto`**
    (`widgets/tutorial_overlay.dart`): un'area nulla salta il ritaglio dello
    scrim (nessun "buco", solo scrim intero) e centra la card a schermo
    invece di posizionarla accanto a un buco — usato per questo primo
    passo, che non ha ancora nulla di reale da evidenziare (non si sa
    ancora quali tab della NavigationBar mostrare). `onConfermaTesto` non
    nullo aggiunge un `TextField` alla card: il pulsante diventa
    "Continua" (non c'è un contatore N/M per questo passo, non fa parte
    della sequenza numerata) e il testo inserito viene passato al callback
    solo se non vuoto. Riusato lo stesso meccanismo `avviaTutorial`
    (`OverlayEntry`+`Completer`+guardia anti-concorrenza) invece di un
    `showDialog` separato: un `TextEditingController` scoped all'intera
    sequenza (non al singolo passo, che essendo uno `StatelessWidget`
    ricreato a ogni `markNeedsBuild()` lo perderebbe) sopravvive al cambio
    di passo. "Salta" mantiene lo stesso significato di sempre (esce
    dall'intero tutorial, non solo dal passo corrente): un tap fuori dalla
    card su questo passo non avanza (a differenza degli altri, dove tocca
    ovunque avanza) — con un campo di testo a schermo un tap fuori è quasi
    sempre accidentale (es. per chiudere la tastiera) e non deve far
    perdere quanto digitato.
  - **`TutorialProvider.impostaNomeCercato`** (nuovo metodo): scrive
    `kPrefPianoTurniUltimaRicerca` (taglia gli spazi, no-op se vuoto) e
    tiene il valore anche in un getter `nomeDalTutorial`, perché
    `PianoTurniScreen` è quasi certamente già montata (pagina principale di
    default, tenuta viva dall'`IndexedStack` di `AppNavigator` da prima
    ancora che il tutorial compaia) con `_nomeCercato` ancora vuoto dalla
    sua `initState`: senza una notifica esplicita il segnalino non
    comparirebbe finché non si ricaricava il piano o si rifaceva una
    ricerca a mano. `PianoTurniScreen.build()` confronta
    `context.watch<TutorialProvider>().nomeDalTutorial` con l'ultimo valore
    già applicato (stesso pattern `_tutorialGestito` di `AppNavigator`) e
    aggiorna `_nomeCercato` in un `postFrameCallback` (build() non può
    chiamare `setState` su se stesso). Stesso motivo condiviso di
    ToolsProvider/NavigazioneProvider/AccountProvider/TemaProvider per il
    provider: schermate diverse restano entrambe montate nell'IndexedStack,
    serve stato condiviso perché un valore impostato in una si rifletta
    nell'altra.
  - **Niente spotlight sul vero tasto "Apri il foglio nel browser" né sulla
    vera griglia del calendario dentro Piano turni**, scelta deliberata
    contro l'apparente maggiore precisione: avrebbe richiesto passare
    `GlobalKey` da `AppNavigator` dentro `PianoTurniScreen` (stesso
    meccanismo di `_navBarKey`, ma per widget interni a una schermata che
    non è quella che genera il tutorial), commutare a quella tab a metà
    sequenza, e — soprattutto — gestire la corsa reale con l'auto-caricamento
    del foglio del mese corrente al primo avvio (asincrono, rete): se non è
    ancora arrivato (o fallisce) non esiste alcuna griglia/tasto reale da
    evidenziare. Tenuto invece il meccanismo esistente (lo spotlight resta
    sull'icona della tab nella NavigationBar, il testo spiega i dettagli):
    Piano turni ha ora 4 passi (era 3) — aggiornamento automatico, pallini
    scoperti col tap per il dettaglio, icona persona (agganciata
    esplicitamente al nome appena inserito nel primo passo), e il tasto per
    aprire il link del foglio nel browser — Tools ne ha 2 (era 1, la
    seconda spiega che Archivio comunicati/Repository formazione sono
    contenuti riservati e le credenziali mancanti vanno richieste ai
    referenti dell'associazione) e Impostazioni ne ha 2 (era 1, la seconda
    rimanda alla sezione Account per il login e ricorda che il tutorial è
    rivedibile da lì).
  - **Test**: `test/providers/tutorial_provider_test.dart` esteso con
    `impostaNomeCercato` (persiste il valore tagliato, no-op su stringa
    vuota/solo spazi). `flutter analyze` pulito, `flutter test` verde
    (190/190).
- **Piano turni: note della colonna I (2026-10-22)**: richiesta esplicita
  dell'utente — nel foglio la colonna I contiene note libere, che possono
  stare su una qualunque delle 4 righe dell'equipaggio (anche tutte). Il
  parser le legge **per riga**, non per blocco: nuovo campo `SlotPiano.note`
  (vuoto se assente), quindi ogni nota resta legata al ruolo della propria
  riga (stessa logica posizionale di titolare/sostituti; letta anche sulle
  righe del centralino). Una nota **non** cambia `buco` (una riga con solo
  la nota resta scoperta) né il riconoscimento dei template ASSISTENZA/
  GETTONE vuoti. In UI le note non stanno dentro la card del blocco (scelta
  dell'utente, dopo una prima versione con la nota sotto ogni riga): un
  pulsante note nell'intestazione, visibile solo se almeno una riga del
  blocco ne ha una, apre un dialog con una tabella Ruolo / In servizio /
  Nota (`_mostraNote`; "In servizio" = sostituto se c'è, altrimenti
  titolare, stessa regola di `giorniInServizio`). La nota compare anche nei
  risultati della ricerca volontario. Inclusa in
  `toMap`/`fromMap` della cache: una cache scritta prima di questa modifica
  (senza il campo) si legge come "nessuna nota" invece di essere invalidata
  — si aggiorna da sola al refresh silenzioso. Test nel gruppo "Note
  (colonna I)" di `piano_mensile_test.dart`.
- **Piano turni: nome dell'assistenza nell'intestazione della card
  (2026-10-22)**: richiesta esplicita — con più assistenze nello stesso
  giorno il solo titolo "Assistenza" non diceva quale fosse. Il nome è la
  cella in colonna A sotto il titolo del blocco (la stessa da cui il parser
  ricava già la fascia): nuovo campo `SlotPiano.descrizione` col testo
  originale (non maiuscolo, quello serve solo per riconoscere la fascia),
  incluso nella cache con lo stesso fallback "campo assente = vuoto" delle
  note. Mostrato come seconda riga dell'intestazione in `_cardBlocco` solo
  per i blocchi ASSISTENZA (per i GETTONE/H12/H24 quella cella contiene solo
  la fascia, già nel titolo).
- **Piano turni: persone aggiuntive oltre ai 4 ruoli (righe "SOC/ALL",
  2026-10-22)**: richiesta esplicita — un blocco (assistenza o turno) può
  avere più di 4 persone: dopo le righe AUT/CAP/SOC/ALL possono seguire una
  o più righe con etichetta "SOC/ALL" in colonna B, ognuna una possibile
  persona in più. È l'unico punto in cui il parser legge la colonna B
  (fino al 2026-12-10, poi anche il turno del centralino), e
  riconosce **solo** "SOC/ALL" (spazi tollerati), non le altre etichette:
  un blocco successivo attaccato senza riga vuota inizia con "AUT" e non va
  assorbito; anche una riga col titolo di un altro blocco in colonna A
  chiude l'estensione. Nuovo ruolo `RuoloPiano.aggiuntivo`: **mai un buco**
  (`SlotPiano.buco` lo esclude, i buchi si contano solo sui 4 ruoli base,
  come chiesto), nessuna voce nel filtro ruoli (non cambierebbe nulla). Una
  riga SOC/ALL vuota genera comunque uno slot (`SlotPiano.postoLibero`),
  mostrato nel dettaglio coi due trattini "—" come ogni colonna vuota (una
  prima versione scriveva "posto libero": scartata dall'utente, l'etichetta
  "Aggiuntivo" basta a distinguerlo) — non il rosso di MANCANTE: l'utente
  vuole vedere che c'è un posto disponibile, senza che conti come buco. Le
  etichette dei ruoli base non sono fisse (esempio reale dell'utente: AUT,
  CAP, SOC/ALL, SOC/ALL, SOC/ALL, SOC/ALL — anche Terzo e Quarto possono
  essere "SOC/ALL"): i primi 4 ruoli restano posizionali, le righe
  aggiuntive partono sempre dalla 5ª.
  Gli aggiuntivi entrano in `cercaNome`/`giorniInServizio` e nel template
  check di ASSISTENZA/GETTONE come i ruoli base.
  **Aggiornamento 2026-12-02:** il parser riconosce anche l'etichetta
  "ALL" (oltre a "SOC/ALL"). Nel foglio reale di dicembre 2026 le righe in
  più sono spesso "ALL", anche mescolate a "SOC/ALL" nello stesso blocco
  (5ª riga "SOC/ALL" vuota, 6ª "ALL" compilata): riconoscendo solo
  "SOC/ALL" il blocco si fermava prima e chi stava dopo spariva dal
  dettaglio e dalla ricerca. Restano escluse AUT/CAP/SOC, per non
  assorbire un blocco attaccato senza riga vuota.
- **Piano turni: tutti i propri turni del mese nel calendario in un colpo
  (2026-10-22)**: richiesta esplicita. L'intent Android di `add_2_calendar`
  crea **un evento alla volta** (si apre l'editor del calendario per
  ognuno), quindi l'export in blocco passa da un unico file .ics su ogni
  piattaforma: `utils/calendario_ics.dart` (`generaIcs`, Dart puro e
  testato, estratto dal vecchio `_eventoIcs` a evento singolo della
  schermata, che ora lo riusa). Turni esportati = `PianoMensile.
  slotInServizio(nome)`, nuova funzione da cui ora deriva anche
  `giorniInServizio` (stessa regola del segnalino: sostituto sì, titolare
  sostituito no) — quindi esattamente i giorni con l'icona persona sul
  calendario. Titolo "CVS (fascia)" come il singolo evento; duplicati
  (stesso inizio/fine/titolo) fusi; i turni senza un orario leggibile nel
  foglio non possono diventare eventi e il dialog di conferma, che elenca
  gli eventi prima di creare il file, dice quanti ne restano fuori. **UID
  deterministico** (inizio + titolo) invece del precedente uuid casuale:
  reimportare lo stesso mese dopo un aggiornamento del foglio, in un'app
  che rispetta l'UID, aggiorna gli eventi invece di duplicarli. Pulsante
  a sola icona (scelta dell'utente; testo "Aggiungi i miei turni al
  calendario" solo nel tooltip) nella legenda, accanto al nome
  cercato (solo se ce n'è uno: i turni esportati sono quelli dei suoi
  segnalini), non nell'AppBar, già piena su schermo di telefono. Su
  Android il file si apre con `apriFileBinarioPiattaforma` ("Apri con"
  `text/calendar`, share sheet come ripiego, stesso percorso dei PDF dei
  comunicati); su desktop/web si salva con `salvaFilePiattaforma` come il
  singolo evento. **Non verificato su Android reale**: se l'app calendario
  predefinita accetti davvero un .ics multi-evento da "Apri con" dipende
  dall'app installata — Google Calendar per Android storicamente non
  importa file .ics (l'import in blocco lì si fa da calendar.google.com),
  Samsung Calendar/Etar sì.
- **Piano turni: un foglio aggiunto sul backend non arrivava nell'app
  (2026-10-23, segnalato dall'utente)**: due cause indipendenti, trovate
  interrogando `GET /api/fogli` di produzione (il foglio nuovo c'era).
  - **Certificato HTTPS del server senza intermedio**: dopo il rinnovo del
    13/10/2026 (wildcard `*.maratuck.com`, Sectigo DV R36) il reverse proxy
    sull'host — non versionato in questo repo, vedi `client_max_body_size`
    più sopra — serve solo il certificato foglia, senza
    `Sectigo Public Server Authentication CA DV R36`. Chrome desktop lo
    recupera da sé (AIA), quindi la versione web nel browser funziona;
    `curl`/`openssl` falliscono con "unable to verify the first
    certificate", e così il client HTTP di Dart (app Android e desktop), che
    non fa AIA: ogni chiamata al backend fallisce, e la sincronizzazione
    fogli, silenziosa di proposito, lo nascondeva del tutto. **Fix lato
    server, non nel codice**: il proxy deve servire la catena completa
    (foglia + intermedio, il "fullchain"). Verifica:
    `openssl s_client -connect ambuturni.maratuck.com:443 -servername
    ambuturni.maratuck.com` deve dare `Verify return code: 0`.
  - **Sincronizzazione solo all'avvio**: `_sincronizzaFogliDalBackend` girava
    solo da `_ripristinaPreferenze` (initState), ma `PianoTurniScreen` resta
    montata nell'`IndexedStack` (Piano turni in navbar è il default) — un
    foglio pubblicato con l'app già aperta non arrivava fino a un riavvio
    completo. Ora riparte anche al ritorno sull'app
    (`WidgetsBindingObserver`, `AppLifecycleState.resumed`, sempre
    silenziosa) e dal pulsante Ricarica dell'AppBar (`_ricaricaTutto`:
    elenco fogli + piano aperto). Solo lì, essendo un'azione esplicita,
    l'errore di rete non viene più ingoiato (`manuale: true` lo rilancia) e
    finisce in una snackbar, insieme al numero di fogli nuovi arrivati.
- **Piano turni: il file .ics non arrivava mai al calendario sui dispositivi
  Apple e su Android web (2026-10-27/28, segnalato dall'utente, tre
  tentativi)**: su Apple c'è solo la versione web (nessun target iOS/macOS),
  e lì il .ics passava da `salvaFilePiattaforma` → `share_plus` → Web Share
  API. Chrome/Edge non condividono file .ics (tipo non ammesso), quindi
  share_plus ripiegava sul download e "funzionava"; Safari (iOS e macOS)
  accetta qualunque file e apre il foglio di condivisione di sistema, dove
  il Calendario non compare — in più il file era etichettato
  `application/json`, residuo del backup. Nuova `salvaCalendarioPiattaforma`
  in `backup_file_web.dart` (in `backup_file_io.dart` delega a
  `salvaFilePiattaforma`, invariato in nativo), niente share_plus:
  - **iOS/iPadOS** (riconosciuto da user agent, iPadOS dal touch perché si
    presenta come Mac): Safari propone "Aggiungi al calendario" solo per una
    vera risposta HTTP `text/calendar` (WebKit esclude apposta text/calendar
    dai tipi text/* visualizzabili come testo). Tentativi falliti, entrambi
    su iPhone reale con la **web app aggiunta alla Home** (il modo in cui
    l'utente usa l'app): v1.17.8 navigava a una `data:text/calendar` URI,
    ignorata in silenzio (e la snackbar diceva comunque "salvato"); v1.17.9
    mandava il file con un form POST nascosto in una finestra nuova
    (`_blank`), ma dalla web app sulla Home iOS apre le finestre nuove in una
    vista Safari separata passandole solo l'URL — il corpo del POST va perso,
    arriva una GET e l'endpoint (solo POST) rispondeva con una pagina di
    errore. Ora (v1.17.10) `GET /api/calendario.ics?d=...`
    (`backend/calendario.go`): il file viaggia nell'indirizzo, compresso con
    zlib (`archive`) e in base64url senza padding (`urlCalendarioBackend` in
    `utils/calendario_ics.dart`) — in chiaro un mese di 62 turni pesa
    10,4 KB, oltre la riga di richiesta da 8 KB di nginx, compresso diventa
    un indirizzo di ~1 KB. Il backend lo decomprime (limite di 1 MiB sul
    testo decompresso, contro i file gonfiati ad arte), accetta solo testo
    che inizi con `BEGIN:VCALENDAR` e finisca con `END:VCALENDAR`, filtra il
    nome file e manda `nosniff`: non diventa un echo generico di HTML. Niente
    salvato sul server. L'indirizzo si apre nello stesso tocco dell'utente,
    senza attese di rete prima (una finestra aperta dopo un'attesa verrebbe
    bloccata come popup): nella web app sulla Home con `window.open` (iOS lo
    mostra nella vista Safari separata, che sa gestire il calendario), in una
    scheda di Safari navigando la pagina stessa (un tipo non visualizzabile
    non la sostituisce). Web app sulla Home riconosciuta da
    `navigator.standalone` (iOS, letto via `dart:js_interop`: `dart:html`
    non lo espone) oppure `display-mode: standalone`.
  - **Android (Chrome)**: anche lì un download via Blob funzionava solo la
    prima volta, poi la snackbar compariva senza alcun file (segnalato
    dall'utente) — Chrome blocca i download automatici dopo il primo nella
    stessa scheda, e l'app web non cambia mai pagina, quindi la scheda non
    si "sblocca" mai fino a un ricaricamento. Stesso indirizzo GET con
    `scarica=1` (→ `Content-Disposition: attachment`) aperto in una scheda
    nuova (`window.open`, chiusa da Chrome a download partito): il limite è
    per scheda, ogni volta riparte da zero. Il file poi si apre dalla
    notifica di download; Google Calendar per Android non importa .ics
    (Samsung Calendar/Etar sì): su Android l'APK, con l'intent nativo, resta
    la via migliore.
  - **Altrove** (computer, Mac compreso): download diretto via Blob con tipo
    `text/calendar`; sul Mac un doppio clic apre Calendario.
  - Sul web nessuna snackbar di esito: lo mostra il browser, e "salvato"
    compariva anche quando non era successo nulla.
  - **Effetto collaterale accettato**: essendo una GET, date e orari dei
    turni esportati finiscono nei log di accesso di nginx (nessun nome: i
    titoli sono solo "CVS (fascia)").
  - **Verificato**: test Dart di `urlCalendarioBackend` (roundtrip zlib,
    lunghezza di un mese pieno), backend con `httptest` sull'indirizzo
    generato da Dart (62 eventi tornati intatti) e su HTML compresso, file
    gonfiato da 5 MB e parametri malformati (tutti 400), `flutter build web`.
    **Il comportamento di iOS va confermato su iPhone reale dopo il deploy**:
    se anche la vista Safari separata mostrasse il calendario come testo, il
    ripiego è un link `webcal://` (sottoscrizione dall'app Calendario).
- **Materiali usati: mezzi e condivisione (2026-10-28)**: tre richieste
  esplicite dell'utente sullo stesso tool — catalogo scaricato da solo,
  elenco dei mezzi anch'esso scaricato, e un selettore per condividere i
  materiali usati con tutti.
  - **Download automatico**: catalogo materiali (stesso upsert per nome di
    prima) e mezzi si scaricano all'apertura del tool, in silenzio come la
    sincronizzazione fogli del Piano turni (offline il tool resta usabile
    coi dati locali), e di nuovo col trascinamento verso il basso, che
    invece mostra l'errore. Tolto il pulsante nuvola dall'AppBar di
    Materiali usati; resta in "Gestisci materiali" come aggiornamento
    manuale esplicito. I mezzi vanno in una cache in SharedPreferences
    (`kPrefMezziCache`), non in una tabella locale: sono solo nomi, e una
    tabella in più avrebbe richiesto migrazione + backup per dei dati che
    si riscaricano da soli.
  - **Mezzi** (`backend/mezzi.go`, tabella `mezzi`): le ambulanze, nome =
    numero a due cifre (richiesta esplicita; validato sia lato server sia
    nella pagina admin, così "7" e "07" non diventano due mezzi), UNIQUE sul
    nome (tabella nuova, a differenza di materiali/ospedali non c'è uno
    storico da rispettare: un doppione dà 409). Lettura pubblica come il
    catalogo materiali, scrittura solo dalla nuova scheda "Mezzi" della
    pagina admin; inclusi nel backup completo del backend.
  - **Selettore del mezzo e interruttore "Condividi" sotto l'AppBar** (una
    riga in `AppBar.bottom`: l'utente li voleva in alto, e nelle actions non
    c'era spazio su telefono). Il mezzo filtra la lista (anche quella
    locale: colonna `materiali_usati.mezzo`, migrazione v13, testo e non
    FK) e precompila il form; "Tutti i mezzi" = nessun filtro.
    "Ripristina tutto" ora toglie solo ciò che la lista mostra
    (`segnaMaterialiRipristinati(ids)` al posto di svuotare la tabella),
    altrimenti col filtro attivo avrebbe cancellato anche i materiali degli
    altri mezzi. Mezzo, interruttore e cache sono locali al device, fuori
    dal backup.
  - **Un'unica lista, l'interruttore decide solo dove vanno i nuovi**:
    locali e condivisi stanno nella stessa lista, mescolati per data (i
    condivisi con l'icona del gruppo e "Condiviso da ..."), qualunque sia la
    posizione dell'interruttore "Condividi", che sceglie solo dove finisce
    il prossimo materiale aggiunto. Una prima versione usava l'interruttore
    per passare tra due liste separate: scartata dall'utente dopo averla
    provata, perché chi ricarica il mezzo doveva guardare due posti per
    sapere cosa manca. Senza login la lista mostra solo i locali, con un
    avviso "Accedi" in testa (che fa solo entrare, non accende la
    condivisione); accendere l'interruttore senza login apre prima la
    pagina di accesso (`_AccessoCondivisiScreen`, lo stesso
    `AccessoRichiesto` dei contenuti riservati) e resta spento se l'accesso
    non va a buon fine — acceso "a vuoto" farebbe credere di condividere.
    Dopo un logout appare spento, e torna acceso al login successivo
    (`_condividi` è la preferenza, `condividiAttivo` la usa solo col login).
    I condivisi si caricano dopo i locali, con una barra sottile invece di
    bloccare la lista; un errore di rete diventa un avviso con "Riprova" in
    testa, i locali restano consultabili. Una riga esistente si modifica
    dove vive (locale o condivisa), indipendentemente dall'interruttore;
    nessuno spostamento da locale a condivisa o viceversa. "Ripristina
    tutto" toglie entrambe le parti visibili, avvisando che i condivisi
    spariscono per tutti. Mescolare per data ha fatto emergere un bug
    preesistente: `saveMaterialeUsato` inseriva i nuovi materiali locali con
    `created_at` NULL esplicito (`toMap` include la chiave, e il DEFAULT
    della colonna vale solo se è omessa), quindi anche l'ordine "dal più
    recente" della vecchia lista non funzionava. Ora l'insert mette `now`;
    per le righe già salvate così la lista ripiega su `updated_at`.
  - **Materiali condivisi** (`backend/materiali_condivisi.go`, tabella
    `materiali_usati_condivisi`): prima e unica risorsa del backend scritta
    dall'APP invece che dalla pagina admin — fin qui il client poteva solo
    leggere. Per questo tutte le rotte (`GET/POST /api/materiali-usati`,
    `PUT /:id`, `POST /:id/quantita`, `POST /ripristina`) richiedono il
    login utente-app (`contentAuthMiddleware`, scelta dell'utente: senza,
    chiunque conoscesse l'indirizzo potrebbe scrivere), e l'autore
    (`creato_da`) viene sempre dal token, mai dal body. Chiunque abbia
    l'accesso può modificare o ripristinare qualunque riga (scelta
    dell'utente: chi ricarica il mezzo di solito non è chi ha usato il
    materiale); una modifica non cambia l'autore. Validazione lato server
    (posizione nel set fisso, mezzo a due cifre, quantità >= 1, lunghezze
    massime) perché qui scrive chiunque abbia un account, non un admin.
    Il materiale è salvato per NOME: gli id dei cataloghi locali sono
    diversi su ogni device. Aprendo in modifica un condiviso il cui nome
    manca nel catalogo locale, il form lo aggiunge (stesso upsert).
  - **+/- come DELTA atomico** (`POST /:id/quantita {delta}`, `UPDATE ...
    SET quantita = GREATEST(1, quantita + $1)`), non come valore: due
    volontari che premono "+" insieme sommano entrambi i tocchi invece di
    sovrascriversi. Lato app resta l'aggiornamento ottimistico, e un
    contatore per riga (`_seqQuantita`) fa applicare solo la risposta
    all'ultimo tocco inviato (con più tocchi rapidi le risposte possono
    arrivare in disordine).
  - **Ripristino per elenco di id**, anche "Ripristina tutto": una riga
    aggiunta da un altro un attimo prima e mai vista resta. Un 404 (o
    `eliminati: 0`) vuol dire "già ripristinato da qualcun altro": la lista
    si ricarica con un messaggio, non un errore (`BackendApiNotFound`,
    nuova sottoclasse come `BackendApiUnauthorized`); 401 → logout come
    negli altri contenuti riservati.
  - **Esclusi di proposito dal backup completo del backend**: sono lo stato
    "cosa manca adesso", e un ripristino (upsert, mai distruttivo) di un
    backup di qualche giorno prima farebbe ricomparire materiali già rimessi
    a posto. La pagina admin li mostra nella scheda "Mezzi" con un
    "Elimina" per togliere una segnalazione sbagliata.
  - **Verificato** (Postgres usa e getta via Podman + `go run` + `curl`):
    validazioni (400), doppione mezzo (409), rotte senza token (401),
    autore preso dal token anche con un `creatoDa` falso nel body, 20 "+"
    in parallelo da due utenti diversi (da 2 a 22 esatti), delta che non
    scende sotto 1, modifica di un altro utente che conserva l'autore,
    ripristino doppio (`eliminati` 1 poi 0) e 404 dopo il ripristino,
    backup con i mezzi e ripristino di un backup senza la sezione. App web
    in Chromium headless contro quel backend: lista mista con e senza
    login, filtro per mezzo, form col mezzo precompilato; pagina admin,
    scheda Mezzi.
    **Da verificare su Android reale** (regola 8): migrazione v13 e i flussi
    di rete con l'APK release.
- **Orario al posto della descrizione in turni e assistenze (2026-11-12,
  DB v14)**: richiesta esplicita. Il campo "Descrizione" di turni e
  assistenze diventa "Orario", un campo di una riga accanto a data e ore
  (sezione "Data, ore e orario" del form, prima era su 3 righe sotto
  "Note"), con suggerimento "es. 12:00 - 18:00". Testo libero, nessun
  formato imposto né validazione, e le ore **non** si calcolano
  dall'orario (scelta dell'utente: restano un campo a parte; dal
  2026-12-10 si possono calcolare a richiesta con l'icona nel campo Ore,
  vedi "Ore calcolate dall'orario"). I servizi
  tengono la loro descrizione in markdown.
  - **Migrazione v14**: le descrizioni già salvate erano tutte orari
    (indicazione dell'utente), quindi passano in `orario` così come sono.
    Niente `ALTER TABLE ... RENAME COLUMN`, che richiede SQLite 3.25 e
    manca sui telefoni con Android < 11: `_rinominaDescrizioneInOrario`
    ricostruisce la tabella come la v8 (FK spente durante `_onUpgrade`, i
    servizi figli restano validi perché gli id dei turni non cambiano),
    ricrea l'indice e non fa niente se la colonna vecchia non c'è più. Gli
    statement CREATE sono copiati nella migrazione, non presi da `_schema`,
    perché la migrazione non deve cambiare quando cambierà lo schema.
  - **Backup**: `importBackup` porta `descrizione` in `orario` nelle righe
    di turni e assistenze dei backup fino alla v13 (`_descrizioneInOrario`),
    altrimenti l'INSERT fallirebbe sulla colonna che non esiste più;
    l'export leggibile (`exportSemplificato`) ha la chiave `orario`.
  - **Ricerca**: `getTurni`/`getAssistenze` cercano in orario e note (e
    nella descrizione dei servizi per i turni), suggerimenti delle barre
    di ricerca aggiornati. Dettagli: riga "Orario" solo se valorizzato.
  - `kVersioneDb` in `database.dart` è ora l'unico punto con la versione
    dello schema (usato da `getDb` e dai test delle migrazioni).
  - **Verificato**: `flutter analyze` senza errori, `flutter test` (nuovo
    `test/db/migrazioni_test.dart`: v13 → v14 con turno, servizio figlio e
    assistenza, colonne, valori, indici; DB nuovo già con `orario`).
    **Da verificare su Android reale** (regola 8): migrazione v14.
- **Campi personalizzati dei servizi (2026-11-12, DB v15)**: richiesta
  esplicita. Ogni servizio ha dei campi in più, definiti dall'utente in
  Impostazioni → Campi dei servizi, con nome e tipo: **tendina** (un valore
  da un menu), **colori** (un valore da un elenco, ognuno col suo colore,
  scelto con chip come i codici), **testo**, **numero**. Valgono per i
  servizi dei turni (un servizio = un paziente), non per turni e
  assistenze. Campi iniziali indicati dall'utente: Sesso (tendina M, F, A),
  Età (numero), Colore invio (colori verde, giallo, rosso — **non** è il
  codice chiamata, che resta com'è).
  - **Dati**: definizioni in `campi_servizio`, valori in `servizi.campi`
    (JSON id campo -> valore, come `tipologie` nei turni: niente tabella di
    collegamento, i valori viaggiano col servizio nel backup e si leggono
    con lui). Per tendina e colori si salva l'**id** dell'opzione
    (`OpzioneCampo`), non il nome: rinominare un valore non tocca i
    servizi, e passare da tendina a colori (stessi id) li conserva. Numeri
    come `num` (`parseNumeroCampo` accetta virgola e punto,
    `formatNumeroCampo` scrive "45" o "37,5"). `CampoServizio.valoreValido`
    dice se un valore vale ancora per la definizione attuale ed è la base di
    tutto il resto: i valori non validi non si mostrano e vengono tolti
    quando la definizione cambia.
  - **Campi iniziali**: id fissi e leggibili (`sesso`, `eta`,
    `colore_invio`, opzioni `m`/`f`/`a` e `verde`/`giallo`/`rosso`), colori
    presi da `kColorPalette` così si ritrovano nel selettore. Inseriti da
    `_inserisciCampiServizioIniziali` sia in `_onCreate` sia nella
    migrazione v15, solo se la tabella è vuota. Si modificano, nascondono
    e cancellano come gli altri (scelta dell'utente).
  - **Mostrato/nascosto** (richiesta dell'utente): un campo nascosto non
    compare nel form e nel dettaglio del servizio, ma i valori restano. Il
    form parte dalla mappa salvata (campi nascosti compresi) e ci scrive
    sopra solo i campi visibili, quindi salvare un servizio non cancella i
    valori nascosti.
  - **Conferme** (decisione dell'utente): eliminare un campo dice quanti
    servizi hanno un valore (`contaServiziConCampo`) e lo toglie da tutti
    (`deleteCampoServizio`); salvare una modifica che rende non validi dei
    valori (valore tolto dall'elenco, tipo cambiato tra testo/numero/scelta)
    dice quanti servizi lo perdono (`contaValoriNonPiuValidi`) e
    `saveCampoServizio` li toglie nella stessa transazione. I conteggi
    decodificano i JSON in Dart, come `contaOccorrenzeTipologie`.
  - **Riordino**: frecce come per le tipologie; `spostaCampoServizio`
    riassegna l'indice a tutti i campi prima dello scambio, così funziona
    anche se dopo un import gli `ordine` hanno buchi o doppioni.
  - **Schermate**: `CampiServizioScreen` (elenco con interruttore
    mostra/nascondi, frecce, menu Modifica/Elimina, "Nuovo campo") e
    `CampoServizioForm` (nome, tipo con `SegmentedButton`, interruttore,
    valori con pallino colore che apre la palette); in Impostazioni la
    voce `_SezioneCampiServizi` con il contatore mostrati/totali apre la
    pagina invece di espandersi, perché i campi non stanno in una lista
    collassabile. Nel form del servizio i campi visibili stanno dopo la
    Descrizione (ordine voluto dall'utente: codici, ospedale, descrizione,
    campi), nell'ordine scelto; nella card del servizio, sempre dopo la
    descrizione, `ValoriCampiServizio` mostra una riga
    "Sesso F · Età 45 · ● Giallo". Nomi
    di campo doppi e valori doppi bloccati nel form (senza UNIQUE nel DB,
    come i materiali). Le definizioni stanno in `AnagraficheProvider`
    (`campiServizio`, `campiServizioVisibili`, `ricaricaCampiServizio`),
    ricaricate anche dopo un import.
  - **Backup**: `campi_servizio` è in `_backupTables`, ma l'import la
    svuota **solo se il backup la contiene** (`_tenuteSeAssentiNelBackup`):
    un backup precedente alla v15 lascerebbe altrimenti il dispositivo
    senza nemmeno i campi iniziali. Le righe dei servizi vecchie non hanno
    `campi` e prendono il default `'{}'`. L'export leggibile ha per ogni
    servizio `campi`: { "nome campo": "valore leggibile" }, nascosti
    compresi.
  - **Verificato**: `flutter analyze` senza errori, `flutter test` (gruppi
    `Modello CampoServizio` e `Campi personalizzati dei servizi` in
    `helpers_test.dart`, migrazione v13 → v15 in `migrazioni_test.dart`).
    App web in Chromium headless (puppeteer-core, 412×860): import di un
    backup v13 con `descrizione` (nessuna riga scartata, orario nel
    dettaglio di turno e assistenza), form del servizio con i tre campi,
    salvataggio e riga nella card, elenco campi, form di Colore invio,
    campo nascosto (sparisce da form e card, il valore torna quando lo si
    rimostra, anche dopo aver salvato il servizio mentre era nascosto),
    nuovo campo di testo, conferma togliendo un valore usato, conferma
    di eliminazione; tema chiaro e scuro.
    **Da verificare su Android reale** (regola 8): migrazioni v14 e v15.
- **Sesso ed età: un campo speciale affiancato (2026-11-12, DB v16)**:
  richiesta dell'utente dopo aver provato la v15, dove Sesso ed Età erano
  due campi separati uno sotto l'altro. Ora sono un solo campo di tipo
  `SESSO_ETA` (id fisso `sesso_eta`), con la tendina del sesso e l'età
  sulla stessa riga del form e due voci "Sesso F  Età 45" nella card.
  - **Fisso**: c'è sempre, si nasconde, si sposta e se ne cambiano i
    valori del sesso (M, F, A all'inizio) come una tendina, ma nome e tipo
    non si cambiano, non compare tra i tipi di "Nuovo campo" (resta
    `tipiCampoServizio`) e non si elimina: niente voce "Elimina" nel menu,
    e `deleteCampoServizio` lo rifiuta con uno `StateError`. Scelta mia,
    l'utente non ha indicato altro: con un campo eliminabile servirebbe un
    modo per ricrearlo.
  - **Valore**: una mappa `{"sesso": id opzione, "eta": numero}`, anche
    con una parte sola. `CampoServizio.pulisci` (ha preso il posto del
    vecchio controllo sì/no) restituisce la parte che vale ancora, così
    togliere un valore del sesso lascia l'età; `contaValoriNonPiuValidi` e
    `_aggiornaValori` (ex `_togliValori`) lavorano su quel valore pulito,
    con `stessoValoreCampo` per confrontare le mappe.
  - **Migrazione v16**: il tipo nuovo va nel CHECK di `campi_servizio`,
    quindi la tabella si ricostruisce (nessuna FK punta lì). Poi
    `_unisciSessoEta` porta i campi `sesso` (tendina) ed `eta` (numero)
    della v15 nel campo speciale, al posto del primo dei due, con i valori
    del sesso di prima e visibile se almeno uno lo era, e riscrive i valori
    dei servizi nella mappa; se l'utente li aveva cancellati tutti e due,
    lo speciale nasce nascosto. I campi iniziali della v15 restano
    congelati in `_campiServizioV15`; una installazione nuova parte da
    `_campiServizioIniziali` (Sesso ed età + Colore invio).
  - **Verificato**: `flutter test` (campo speciale nel modello, valori,
    eliminazione rifiutata, sesso tolto che tiene l'età; migrazione
    v15 → v16 con Età nascosta e spostata, un campo dell'utente e servizi
    con valori interi, parziali o assenti; v13 → v16). Su Waydroid
    (debug sopra la v15 già installata): elenco con Sesso ed età speciale
    e il campo creato dall'utente intatto. Web in Chromium: form con
    sesso ed età affiancati sotto la descrizione, card, modifica del campo
    speciale, menu senza "Elimina".
    **Da verificare su Android reale** (regola 8): migrazioni v14–v16.
- **Lista dei campi condivisa con un file (2026-11-12)**: richiesta
  esplicita, "condividere e impostare la lista dei campi". Scelte
  dell'utente: **con un file** (non dal backend condiviso) e **unione**
  all'import (non sostituzione).
  - In Campi dei servizi due icone nell'AppBar: "Esporta la lista"
    (`exportCampiServizio`, JSON con `formato: ambuturni_campi_servizio`,
    gli id, i valori e la visibilità, condiviso come il backup) e "Importa
    una lista" (`importCampiServizio`, accetta anche un backup completo,
    che ha la tabella `campi_servizio`, come l'import degli ospedali).
  - **Unione** (`unisciCampi` in `utils/campi_condivisi.dart`, Dart puro):
    un campo si riconosce per id, poi per nome senza badare alle
    maiuscole, e lo speciale anche solo dal tipo. Di un campo riconosciuto
    restano l'id e i valori dell'elenco che il file non ha (in fondo);
    nome, tipo, visibilità e valori del file vincono, e i valori
    riconosciuti tengono l'id del dispositivo, a cui puntano i servizi. Un
    campo con lo stesso nome ma un tipo incompatibile (passare da testo a
    numero farebbe perdere valori) non si tocca e finisce nel messaggio.
    L'ordine diventa quello del file, coi campi solo del dispositivo dopo.
    Risultato: nessun campo sparisce e **nessun valore dei servizi va
    perso**, quindi niente conferma prima dell'import, solo un messaggio
    con quanti campi sono stati aggiornati, aggiunti o saltati.
    `salvaListaCampiServizio` scrive la lista in una transazione sola,
    senza toccare i servizi.
  - **Verificato**: `test/utils/campi_condivisi_test.dart` (andata e
    ritorno del file, backup completo, voci rovinate, unione per id e per
    nome, tipo incompatibile, tendina → colori, speciale, id già usato) e
    un test di `salvaListaCampiServizio`. Web in Chromium: esporta, poi
    import di una lista con un valore di colore in più, un campo nuovo e
    un altro ordine.
- **Campi orario e combo box (2026-11-12, DB v17)**: richiesta esplicita,
  due tipi in più per i campi personalizzati.
  - **Orario** (`ORARIO`): un'ora del giorno scelta con `showTimePicker`
    forzato a 24 ore, salvata come testo "HH:MM" (valido solo in quel
    formato); nel form un campo senza tastiera con l'icona dell'orologio e
    una x per toglierla. Interpretazione mia di "orario": un'ora sola (es.
    l'ora della chiamata), non un intervallo come l'orario dei turni.
  - **Combo box** (`COMBO`): per l'utente "combo box" vuol dire **scelta
    multipla** (una prima versione con un menu e testo libero era un
    malinteso): si spuntano uno o più valori dell'elenco con dei
    `FilterChip`. Si salva la **lista degli id** scelti, nell'ordine
    dell'elenco; come per la tendina rinominare un valore non tocca i
    servizi, e toglierlo lo toglie dalle liste. Nella card e nel CSV i nomi
    separati da virgola.
  - **Cambio di tipo** (`CampoServizio.convertiDa`): tra tendina/colori e
    combo box cambia la forma del valore (un id o una lista di id), quindi
    `saveCampoServizio` legge la definizione vecchia e converte: verso la
    combo l'id diventa una lista di uno, verso la tendina resta il primo
    valore scelto. `contaValoriNonPiuValidi` conta solo i valori persi
    davvero (`valorePerso`: una combo con più valori che torna tendina ne
    perde), non quelli che cambiano solo forma. Nell'unione di una lista
    importata la combo box si unisce solo con un'altra combo box.
  - Nel form del campo i sei tipi sono `ChoiceChip` con l'icona, che vanno
    a capo: il `SegmentedButton` di prima non ci stava più in larghezza.
  - **Migrazione v17**: i due tipi vanno nel CHECK di `campi_servizio`,
    ricostruita come nella v16; i valori dei servizi non cambiano.
  - **Verificato**: `flutter test` (valori validi, etichette, `convertiDa`
    nei due sensi, tendina → combo → tendina su servizi veri, unione,
    CSV, migrazione v16 → v17). Web in Chromium: chip dei tipi, esempio
    "es. Patologie" nel nome, orologio a 24 ore, scelta multipla di due
    valori, valori nella card. **Da verificare su Android reale**
    (regola 8): migrazioni v14–v17.
- **Colore invio tolto dai campi iniziali (2026-11-12, dopo la 1.19.0)**:
  richiesta esplicita. Una installazione nuova parte solo con Sesso ed età;
  anche `_campiServizioV15` (i campi che la v15 crea a chi aggiorna da una
  versione precedente) non lo crea più, così chi aggiorna adesso dalla 1.18
  ha gli stessi campi di un'installazione nuova. Chi ha già la 1.19.0 lo
  tiene, coi suoi valori: nessuna migrazione lo cancella, lo si elimina a
  mano da Impostazioni → Campi dei servizi se non serve.
- **Tabella orari (2026-11-12, DB v18)**: richiesta esplicita, un tipo di
  campo `TABELLA_ORARI` "dove posso aggiungere diversi campi e una tabella
  con il nome e accanto l'orario". Le righe sono le opzioni del campo
  (es. Chiamata, Arrivo sul posto, Partenza: "Righe della tabella" nel
  form del campo); il valore è una mappa id riga -> "HH:MM" con le sole
  righe compilate, quindi togliere una riga toglie solo la sua ora
  (`pulisci` tiene le altre, `valorePerso` lo conta).
  - **Form del servizio**: una tabella con bordo, una riga per voce col
    nome a sinistra e l'ora a destra; si tocca la riga e si sceglie l'ora
    con l'orologio a 24 ore, che parte da adesso (comodo durante il
    servizio), la x la toglie. La scelta dell'ora è `_chiediOra`, la
    stessa del campo orario.
  - **Card**: sotto le altre voci, una tabellina col nome del campo e solo
    le righe compilate (`Table` a colonne intrinseche, cifre tabulari).
  - **CSV**: una colonna per riga, "Orari - Chiamata"; si unisce solo con
    un'altra tabella orari nell'import della lista.
  - **Migrazione v18**: il tipo nel CHECK di `campi_servizio`, ricostruita
    come nella v16 e nella v17.
  - **Verificato**: `flutter test` (righe tolte e ore non valide scartate,
    etichetta, riga tolta che lascia le altre su un servizio vero, colonne
    del CSV, migrazione v17 → v18 con Colore invio che resta). Web in
    Chromium: tabella creata con tre righe, due ore segnate
    dall'orologio, tabellina nella card.
    **Da verificare su Android reale** (regola 8): migrazioni v14–v18.
- **Combo con ricerca (2026-11-12, DB v19)**: richiesta esplicita, un
  tipo `COMBO_RICERCA` "dove posso selezionare più voci cercandole".
  Stesso valore della combo box (lista di id, `tipoMultiplo`), quindi si
  passa da un tipo all'altro e si uniscono all'import senza toccare i
  servizi; cambia solo il controllo nel form, `SceltaConRicerca` in
  `widgets/campi_servizio.dart`: in alto i valori scelti come `InputChip`
  con la x, sotto un campo di ricerca (`RawAutocomplete`, stesso stile
  della lista di `OspedalePicker`) che filtra per "contiene" senza badare
  alle maiuscole e mostra solo i valori non ancora scelti; Invio sceglie il
  primo trovato, e dopo una scelta il campo si svuota e tiene il cursore
  per cercare il successivo. Pensata per elenchi lunghi (es. patologie):
  nell'elenco dei campi, oltre sei valori si mostra solo quanti sono.
  - **Niente più CHECK sul tipo (v19)**: ogni tipo nuovo (v16, v17, v18)
    aveva richiesto di ricostruire `campi_servizio` per allargare il CHECK.
    La v19 la ricostruisce un'ultima volta senza, e il tipo lo controlla
    l'app: `campiDaJson` scarta i tipi sconosciuti, e un campo di un tipo
    che questa versione non conosce (es. da un backup di una versione più
    nuova) resta nelle Impostazioni ma non si mostra nel form né nella card
    (`CampoServizio.tipoSupportato`, filtrato in `campiServizioVisibili`).
    I tipi futuri non richiedono più una migrazione.
  - I test delle migrazioni v16–v18 non controllano più che il DB rifiuti
    un tipo sconosciuto: le migrazioni girano sempre fino all'ultima
    versione (i blocchi guardano solo `oldVersion`), quindi dopo la v19 il
    CHECK non c'è comunque.
  - **Verificato**: `flutter test` (etichetta, conversione con la combo
    box e la tendina, `tipoSupportato`, unione combo/combo con ricerca,
    migrazione v18 → v19 senza CHECK, con un tipo futuro che entra). Web
    in Chromium: campo con otto patologie, ricerca "dia" → Diabete, poi
    "iper" + Invio → Ipertensione e "bp" → BPCO senza ritoccare il campo.
    Attenzione per i test futuri: con la semantica di Flutter attivata
    (`flt-semantics-placeholder`, usata per trovare gli elementi per
    testo) il campo riprende il fuoco ma i tasti non arrivano più; senza
    semantica, come per un utente, funziona. **Da verificare su Android
    reale** (regola 8): migrazioni v14–v19.
- **Servizi in CSV (2026-11-12)**: richiesta esplicita, "esportare i
  servizi in formato CSV"; scelta dell'utente: tutti i servizi, senza
  filtri. Pulsante "Esporta servizi in CSV (Excel)" in Impostazioni →
  Backup (`exportServiziCsv` in `backup.dart`, formato in
  `utils/servizi_csv.dart`, Dart puro).
  - Una riga per servizio, coi dati del turno: Data, Turno n.,
    Associazione, Tipologia, Orario turno, Servizio n. (posizione nel
    turno, contata in Dart perché `ordine` può avere buchi), codici,
    Ospedale, Città, Descrizione, poi una colonna per ogni campo
    personalizzato nell'ordine delle Impostazioni, **nascosti compresi**
    (è un export dei dati, come quello leggibile); lo speciale fa due
    colonne, Sesso ed Età. Ordinato per data del turno.
  - Pensato per Excel/LibreOffice in italiano: separatore `;` (la virgola
    è il separatore decimale), numeri con la virgola, date GG/MM/AAAA, BOM
    UTF-8 in testa (senza, Excel legge male gli accenti) e righe chiuse da
    CRLF; virgolette solo dove servono (`;`, virgolette, a capo nelle
    descrizioni markdown). Condiviso con `salvaFileBinarioPiattaforma` per
    avere il tipo `text/csv`: `salvaFilePiattaforma` sul desktop propone
    solo `.json`.
  - **Verificato**: `test/utils/servizi_csv_test.dart` (intestazione,
    BOM, CRLF, numeri con la virgola, celle tra virgolette, valori non più
    validi vuoti, nessun servizio). Web in Chromium: il file condiviso ha
    la riga del servizio con sesso, età e colore.
- **Piano turni: niente fasce preimpostate (2026-12-10)**: richiesta
  esplicita, "togli i preset di sera e notte e leggi tutto quello che dice
  il file", poi "nel parse voglio togliere le fasce preimpostate, voglio
  solo i dati provenienti dal foglio". Caso trovato dall'utente nel foglio
  di dicembre 2026: in `MER 9` un terzo blocco H24 sotto SERA e NOTTE, con
  `CVB` in colonna A al posto della fascia e orario `20:00 - 06:00`. Il
  parser non trovava MATT/POM/SER/NOT e usava il default della scheda
  (mattina se "DIURNO", sera altrimenti): la card diceva "H24 · Sera",
  l'evento "CVS (sera)", e il blocco finiva tra quelli di sera.
  - **Parser senza fasce**: tolto `FasciaPiano` (e in React `FasciaPiano`,
    `FASCE_PIANO`, `ETICHETTA_FASCIA`) e il campo `fascia` di `SlotPiano`.
    Il turno è solo testo del foglio, in `SlotPiano.descrizione`: per i
    blocchi a 4 ruoli la seconda riga in colonna A ("SERA", "CVB", il nome
    dell'assistenza), per il centralino la colonna B della sua riga
    ("MATTINA", "POMERIGGIO", "SERA"). "DIURNO" nel nome della scheda non
    cambia più la lettura.
  - **Centralino**: la prima riga è sempre uno slot; la seconda solo se in
    colonna B ha un testo che non è l'etichetta di un ruolo (AUT, CAP, SOC,
    ALL, SOC/ALL): nella diurna c'è "POMERIGGIO", nella serale "ALL".
  - **UI (Flutter e React), scelte dell'utente**: testo come nel foglio
    ("H24 · SERA", "H24 · CVB", solo "H24" se vuoto; evento "CVS (SERA)",
    "CVS (CVB)"; etichetta di riga del centralino "MATTINA", o
    "Centralino" se vuota). Colori e ordine li decide la schermata dalla
    parola scritta (`_parola` in `piano_turni_screen.dart`, `parola` in
    `schermate/piano/aspetto.ts`, stesse parole di prima: MATT/POM/SER/NOT):
    giallo, arancio, verde, blu come prima, grigio `#9E9E9E` per tutto il
    resto, con la voce "Altro" in legenda solo nei mesi che ne hanno. Un H24
    grigio va dopo l'H24 di notte, un H12 grigio con quelli di sera/notte.
    Nel nome del file `.ics` l'etichetta tiene solo `[A-Za-z0-9_-]`,
    perché è testo libero del foglio.
  - **Cache**: non scrive più `fascia`; le cache vecchie si leggono
    ignorandola (il centralino lì ha la descrizione vuota fino al refresh).
    La cache è condivisa sul web con la versione Flutter già pubblicata,
    che non trova `fascia`, la tratta come assente e riscarica.
  - **Verificato**: `flutter test` (caso CVB con le celle vere, centralino
    con i turni in colonna B, NOTTE su scheda diurna, colonna B vuota),
    `npm test` (stessi casi più `aspetto.test.ts` per titoli, eventi,
    colori e ordine). Parser e schermata React provati sui fogli veri di
    agosto, novembre e dicembre 2026: stessi colori e stesso ordine di
    prima, testo come nel foglio, il CVB del 9 dicembre grigio dopo la
    notte.
- **Piano turni: blocchi senza titolo, da sistemare (2026-12-10)**:
  richiesta esplicita ("se ci sono blocchi del genere voglio che mi mostri
  che c'è qualcosa da sistemare"). Nei fogli veri ci sono blocchi con i
  nomi ma senza titolo, descrizione né orario, sempre nel terzo blocco
  della scheda: 5 da agosto a dicembre 2026, due annullati (GIO 8
  ottobre con "annullata" in colonna D, SAB 17 ottobre con "ANNULLATA"
  nelle note), tre senza indicazioni (GIO 15 ottobre, MAR 3 novembre,
  GIO 10 dicembre). Prima il parser li saltava, perché riconosce i blocchi
  dal titolo in colonna A.
  - Parser: colonna A vuota sulla riga con "AUT" in colonna B = blocco
    senza titolo, letto come un blocco a 4 ruoli (righe SOC/ALL comprese)
    con `macro` vuota (`SlotPiano.senzaTitolo` / `senzaTitolo`). Senza
    descrizione né nomi resta spazio predisposto, come le assistenze: ogni
    scheda ne ha due o tre.
  - Nessun buco nei blocchi senza titolo (`buco` li esclude): il segnale è
    "da sistemare" per tutto il blocco, scelta dell'utente al posto dei
    pallini. I nomi contano come in servizio con le regole di sempre (scelta
    dell'utente); senza orario non entrano nell'export del calendario.
  - UI (Flutter e React): card grigia "Senza titolo" con l'avviso "Nel
    foglio manca il titolo del blocco: da sistemare", triangolo
    `warning_amber`/`WarningAmber` rosso nell'angolo in alto a sinistra del
    giorno (a destra c'è il segnalino persona), "· da sistemare" accanto al
    conteggio dei buchi, voce "Da sistemare" in legenda solo nei mesi che ne
    hanno. Card in fondo al giorno (priorità 11, "altro").
  - **Verificato**: test Flutter e React sul caso GIO 10 con le celle vere
    e sullo spazio predisposto; parser React sui fogli veri di agosto–
    dicembre: escono esattamente i 5 blocchi, nient'altro cambia.

- **Ore calcolate dall'orario, a richiesta (2026-12-10)**: richiesta
  esplicita, "un pulsante/icona per calcolare l'orario del turno
  dall'orario inserito" (letto come: le ore dall'orario). Nel campo Ore di
  turni e assistenze c'è un'icona `calculate_outlined` /
  `CalculateOutlined` "Calcola dall'orario": legge l'Orario e scrive le ore
  nel campo, che resta modificabile. Niente calcolo automatico: la scelta
  del 2026-11-12 (le ore sono un campo a parte) resta.
  - `oreDaOrario` in `lib/utils/format.dart` e `react/src/utils/format.ts`:
    primo intervallo del testo, ":" o "." tra ore e minuti, minuti
    facoltativi ("8 - 14"), trattino lungo ammesso. Fine prima dell'inizio
    = giorno dopo ("23:30 - 7:00" = 7h 30m), inizio uguale alla fine = 24
    ore (un H24). Ore oltre 24 o minuti oltre 59: nessun risultato. Senza
    un intervallo riconoscibile l'icona avvisa "Scrivi l'orario come 18:30
    - 23:30 per calcolare le ore" e non tocca il campo.
  - In Flutter l'icona è nei due form (`turno_form.dart`,
    `assistenza_form.dart`), in React nel `FormAttivita.tsx` unico.
  - **Verificato**: `test/utils/format_test.dart` (nuovo) e
    `react/src/utils/format.test.ts`: formati del foglio, mezzanotte, 24
    ore, testi non validi.

---

## Funzionalità implementate

Dettagli/motivazioni dei punti più delicati sono in "Decisioni tecniche
rilevanti"; qui solo l'inventario di cosa esiste.

- ✅ **Turni**: lista con filtro/ricerca, form completo, dettaglio con servizi
  (CRUD + riordino, descrizione markdown), tipologie multi-select, numerazione automatica.
- ✅ **Vista calendario turni e assistenze**: griglia mensile con pallini
  colorati per associazione, elementi del giorno selezionato, FAB con data
  precompilata; toggle lista/calendario in AppBar, persistito tra i riavvii
  (preferenza separata per turni e assistenze).
- ✅ **Equipaggio**: form 1ª/2ª parte con "Copia 1ª → 2ª"; affiancate per ruolo nel dettaglio.
- ✅ **Note** (turno/assistenza): card dedicata in markdown, editor a schermo intero.
- ✅ **Assistenze**: come i turni ma senza tipologia né servizi; ricerca
  testuale (orario/note) e vista calendario come i turni.
- ✅ **Orario** di turni e assistenze (v14, prima "Descrizione"): campo di
  una riga accanto a data e ore, es. "12:00 - 18:00".
- ✅ **Campi personalizzati dei servizi** (v15, Impostazioni → Campi dei
  servizi): tendina, colori, testo, numero, orario, combo box, combo con
  ricerca o tabella orari, mostrati o nascosti,
  riordinabili; parte Sesso ed età (campo speciale, affiancati, v16:
  Colore invio non c'è più tra i campi iniziali); valori nel form e nella card del
  servizio, sotto la descrizione. La lista si esporta in un file e si
  importa unendola a quella del dispositivo.
- ✅ **Servizi in CSV** (Impostazioni → Backup): tutti i servizi, una riga
  ciascuno coi dati del turno e i campi personalizzati, pronto per Excel.
- ✅ **Statistiche**: 6 card aggregate, filtro associazione, si aggiornano anche dopo import.
- ✅ **Anagrafiche** (raggiungibile dall'AppBar di Attività): CRUD
  associazioni/persone/ospedali/tipologie turno, "Vedi turni" per
  persona/ospedale, export/import ospedali, badge con quante volte ogni
  voce compare in turni/assistenze/servizi.
- ✅ **Impostazioni**: backup, Tools attivi (attiva/disattiva i tool
  mostrati in Tools), backend condiviso, navigazione, account (login/cambio
  password/logout utente-app).
- ✅ **Backup**: export/import JSON completo e leggibile, nomi file con timestamp.
- ✅ **Combobox con creazione inline** per persone/ospedali/materiali.
- ✅ **Tools → Materiali usati**: catalogo + utilizzi (quantità/unità/
  mezzo/posizione), nessuno storico. Catalogo materiali e mezzi scaricati in
  automatico dal backend (all'apertura e col trascinamento verso il basso).
  Un'unica lista con i materiali locali e quelli condivisi con tutti (login
  utente-app; chiunque abbia l'accesso può modificarli o ripristinarli).
  Sotto l'AppBar: selettore del mezzo (filtra la lista, precompila i nuovi)
  e interruttore "Condividi" che sceglie dove finiscono i nuovi materiali.
- ✅ **Tools → Piano turni**: calendario equipaggi/buchi dal foglio Google
  mensile dell'associazione (pallini per fascia, dettaglio per blocco, filtri
  ruolo, aggiunta del turno al calendario di sistema). Sincronizza in
  sottofondo i fogli salvati sul backend condiviso (merge additivo,
  disattivabile in Impostazioni → Backend condiviso). Al primo utilizzo
  (nessun link mai incollato) apre da solo il foglio del mese corrente se
  già pubblicato dall'associazione; frecce ← → per saltare al mese
  precedente/successivo tra i fogli salvati. Note della colonna I
  consultabili a tabella da un pulsante sulla card del blocco. Nome
  dell'assistenza sotto il titolo della card. Persone aggiuntive oltre ai
  4 ruoli (righe "SOC/ALL"), mai contate come buchi. Pulsante per creare
  un unico file calendario (.ics) con tutti i propri turni del mese.
- ✅ **Tools → Lista ospedali**: ricerca ospedali per nome/via/città/regione,
  vista elenco raggruppata per regione, pulsante Naviga (Google Maps o
  Waze) e vista mappa con tutti gli ospedali geocodificati automaticamente
  (nessuna API key) o con coordinate/regione inserite a mano nel form
  Ospedale. Anagrafica ospedali esportabile/importabile a parte
  (Impostazioni → Ospedali), upsert per nome, senza toccare il resto dei
  dati. Ospedali scaricabili per città o per regione anche dal backend
  condiviso (`backend/`).
- ✅ **Tools → Repository formazione**: apre nel browser l'unico link
  condiviso ai materiali di formazione, impostato dalla pagina admin del
  backend condiviso. CONTENUTO RISERVATO: richiede login (account
  utente-app, creato solo dalla pagina admin).
- ✅ **Tools → Archivio comunicati**: elenco dei PDF caricati dall'admin sul
  backend condiviso, raggruppati per mese, tap per aprirli con un lettore
  PDF esterno (vero "Apri con" su Android via `open_filex`). Titolo/
  descrizione/tag opzionali, compilabili dopo il caricamento dalla pagina
  admin — assenti, la card mostra il nome file. Campo di ricerca (nome file
  o titolo) e chip di filtro per tag (multi-selezione, OR), entrambi lato
  client sulla lista già scaricata. CONTENUTO RISERVATO: richiede login
  (account utente-app).
- ✅ **Impostazioni → Account**: login/logout con le credenziali
  utente-app (create solo dalla pagina admin del backend condiviso, mai da
  questa app) che sbloccano i contenuti riservati (Repository formazione,
  Archivio comunicati); cambio password, obbligatorio al primo accesso con
  la password provvisoria data dall'admin, poi libero in ogni momento.
- ✅ **Impostazioni → Backend condiviso**: indirizzo del server (spostato da
  Lista ospedali) e interruttore per la sincronizzazione automatica dei
  fogli turni (default attivo).
- ✅ **Impostazioni → Navigazione**: scelta della pagina principale
  all'avvio (Attività, Tools o Piano turni), interruttore per disattivare/
  nascondere insieme le tab Attività (turni + assistenze) e Statistiche, e
  interruttore per spostare il tool Piano turni dalla tab Tools a una voce
  propria nella barra di navigazione.
- ✅ **Impostazioni → Aspetto**: selettore Sistema/Chiaro/Scuro per il tema
  dell'app (default: Sistema, segue il tema del device).
- ✅ **Backend condiviso** (`backend/`, Go+PostgreSQL): API pubblica di sola
  lettura per ospedali (per città/regione), fogli turni, catalogo
  materiali e mezzi + pagina admin (login) per gestirli uno alla volta o in
  blocco da file JSON, incorporato nell'immagine Docker della versione web.
  Gestisce anche gli account utente-app (contenuti riservati dell'app) e i
  comunicati PDF, entrambi creabili/caricabili SOLO dalla pagina admin, e i
  materiali usati condivisi, scritti dall'app con login (la pagina admin li
  mostra e può eliminarli). Pagina admin
  con backup/ripristino completo con un click (tab "Backup"): un solo file
  .zip con tutte le tabelle, PDF e account inclusi, upsert non distruttivo al
  ripristino.
- ✅ **Tutorial di navigazione**: overlay spotlight a schermo intero mostrato
  al primo avvio, rivedibile da Impostazioni → Navigazione. Primo passo:
  chiede il cognome (o nome) per segnalare subito i propri turni nel
  calendario del Piano turni; poi un passo per ogni tab visibile in basso
  (Piano turni ne ha più di uno: aggiornamento automatico, pallini
  scoperti, icona persona, tasto per aprire il link del foglio nel
  browser; Tools spiega anche che Archivio comunicati/Repository
  formazione richiedono credenziali da richiedere all'associazione).
- ✅ Windows desktop, web (Chrome/Edge), icona app personalizzata, 275 test unitari.
- ✅ **CI/Release**: build APK su GitHub Actions (runner GitHub-hosted),
  Release automatica sui tag `vX.Y.Z`.

## TODO

Le voci completate sono già documentate in Funzionalità implementate/Decisioni
tecniche e vengono rimosse da qui una volta chiuse, per non tenere in questo
elenco un changelog duplicato.

(La sincronizzazione completa dei dati dell'app con un backend non è più in
programma: il backend condiviso serve solo elenco ospedali, fogli turni e
catalogo materiali — vedi Decisioni tecniche — il backup JSON locale resta
l'unico modo per spostare i dati "vivi" — turni, persone, assistenze... —
tra device.)

Nessuna voce aperta al momento.