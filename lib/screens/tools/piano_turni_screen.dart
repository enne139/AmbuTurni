import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:add_2_calendar/add_2_calendar.dart';
import 'package:flutter/foundation.dart' show compute, kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import 'package:http/http.dart' as http;
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../db/backup_file.dart';
import '../../providers/app_provider.dart';
import '../../utils/backend_api.dart';
import '../../utils/calendario_ics.dart';
import '../../utils/format.dart';
import '../../utils/piano_cache.dart';
import '../../utils/piano_mensile.dart';
import '../../utils/platform_check.dart';
import '../../utils/prefs_keys.dart';
import '../../utils/theme.dart';


// Preferenze persistenti (chiavi in utils/prefs_keys.dart, condivise col
// backup): link dell'ultimo foglio (ricaricato all'apertura), archivio dei
// fogli per mese (come lo "storico" del tool HTML: ogni mese ha un suo
// foglio Google, senza archivio si dovrebbe re-incollare il link a ogni
// cambio mese), ruoli esclusi dal conteggio buchi (es. il Quarto, spesso
// scoperto per scelta: senza filtro ogni giorno avrebbe un pallino e i
// pallini non direbbero nulla) e ultima ricerca volontario (segnalini).

/// Parola del foglio che dà colore e posto in sequenza a un turno. Il
/// parser non ha fasce (tiene solo il testo del foglio): è la schermata che
/// riconosce SERA, NOTTE... per colorare. Il testo mostrato resta quello
/// del foglio.
enum _Parola { mattina, pomeriggio, sera, notte }

/// La parola scritta nel foglio per il turno, null se non è una delle
/// quattro (es. "CVB"). Basta l'inizio: nei fogli compaiono "MATT",
/// "POMERIGGIO ", "TURNO POMERIGGIO"...
_Parola? _parola(SlotPiano s) {
  final t = s.descrizione.toUpperCase();
  if (t.contains('MATT')) return _Parola.mattina;
  if (t.contains('POM')) return _Parola.pomeriggio;
  if (t.contains('SER')) return _Parola.sera;
  if (t.contains('NOT')) return _Parola.notte;
  return null;
}

// Colori delle parole, ripresi dalla legenda del tool HTML originale
// (mattina giallo, pomeriggio arancio, sera verde, notte blu) ma saturati
// per il tema scuro; violetto per assistenze/gettoni come nell'originale.
const _coloriParola = {
  _Parola.mattina: Color(0xFFFFEB3B),
  _Parola.pomeriggio: Color(0xFFFF9800),
  _Parola.sera: Color(0xFF4CAF50),
  _Parola.notte: Color(0xFF2196F3),
};
// Grigio per i turni con un'altra parola nel foglio (es. "CVB"): un colore
// di sera o notte direbbe il falso.
const _coloreAltro = Color(0xFF9E9E9E);
const _coloreAssistenza = Color(0xFFBA68C8);
// Segnalino "nome cercato" sul calendario: ciano, l'unico colore che non
// collide né coi pallini delle fasce né col kPrimary di selezione/oggi.
const _coloreNomeCercato = Color(0xFF26C6DA);

Color _colorePerSlot(SlotPiano s) => s.assistenza
    ? _coloreAssistenza
    : (_coloriParola[_parola(s)] ?? _coloreAltro);

/// "H24 · SERA", "H24 · CVB": il testo com'è scritto nel foglio, o solo
/// "H24" se il foglio non scrive niente.
String _conFascia(String prefisso, SlotPiano s) =>
    s.descrizione.isEmpty ? prefisso : '$prefisso · ${s.descrizione}';

/// Descrizione compatta di uno slot (usata nei risultati di ricerca):
/// stessa forma dei titoli delle card del dettaglio giorno.
String _titoloSlot(SlotPiano s) {
  if (s.ruolo == RuoloPiano.centralino) return _conFascia('Centralino', s);
  if (s.macro == 'ASSISTENZA') return 'Assistenza';
  if (s.macro == 'GETTONE') return 'Gettone';
  // Il foglio non dà un titolo: lo dice la card, non se ne inventa uno.
  if (s.senzaTitolo) return _conFascia('Senza titolo', s);
  return _conFascia(s.macro, s);
}

/// Etichetta di riga di uno slot del centralino: il turno scritto in
/// colonna B ("MATTINA"), o "Centralino" se il foglio non ne scrive uno.
String _etichettaCentralino(SlotPiano s) =>
    s.descrizione.isEmpty ? 'Centralino' : s.descrizione;

/// Una voce del menù ⋮ dell'AppBar del piano: icona ed etichetta insieme,
/// così ogni voce del menù si disegna allo stesso modo.
class _AzionePiano {
  final IconData icona;
  final String etichetta;
  final VoidCallback onPressed;
  const _AzionePiano(this.icona, this.etichetta, this.onPressed);
}

/// Tool "Piano turni": carica il foglio Google mensile dei turni
/// dell'associazione (stesso foglio del tool HTML preesistente) e lo mostra
/// come calendario: pallini colorati per fascia sui giorni con buchi, tap su
/// un giorno per vedere gli equipaggi blocco per blocco coi ruoli scoperti.
class PianoTurniScreen extends StatefulWidget {
  const PianoTurniScreen({super.key});

  @override
  State<PianoTurniScreen> createState() => _PianoTurniScreenState();
}

class _PianoTurniScreenState extends State<PianoTurniScreen>
    with WidgetsBindingObserver {
  final _urlCtrl = TextEditingController();
  PianoMensile? _piano;
  bool _loading = false;
  String? _errore;
  int _giornoSelezionato = 1;
  Set<RuoloPiano> _ruoliEsclusi = {};
  // Archivio dei fogli salvati: chiave "aaaa-mm" (ordinabile), valore URL.
  Map<String, String> _fogliSalvati = {};
  // Chiavi rimosse esplicitamente dall'utente: escluse dal merge additivo
  // della sincronizzazione automatica, altrimenti un foglio ancora presente
  // sul backend "resusciterebbe" alla riapertura successiva.
  Set<String> _fogliRimossi = {};
  // Nome dell'ultima ricerca volontario: i giorni in cui compare hanno un
  // segnalino sul calendario. Persiste tra i riavvii (tipicamente si cerca
  // sempre il proprio nome: i segnalini mostrano i propri turni a colpo
  // d'occhio senza rifare la ricerca).
  String _nomeCercato = '';
  // Ultimo valore di TutorialProvider.nomeDalTutorial già applicato: la
  // schermata è quasi sempre già montata (IndexedStack) quando il passo
  // "cognome" del tutorial viene confermato, con _nomeCercato ancora vuoto
  // da initState — senza questo confronto in build() il segnalino non
  // comparirebbe finché non si ricarica il piano o si rifà una ricerca.
  String? _ultimoNomeTutorialApplicato;
  // Valorizzato solo dal tentativo automatico al primo avvio (vedi
  // _ripristinaPreferenze) quando non trova un foglio per il mese corrente:
  // spiega nel form perché compare vuoto invece di aprirsi da solo, così
  // l'utente non si chiede se l'auto-apertura sia semplicemente sparita.
  // Non è un errore di caricamento (quello resta _errore): qui il server
  // può essere irraggiungibile o semplicemente non avere ancora quel mese.
  String? _messaggioPrimoAvvio;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _ripristinaPreferenze();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _urlCtrl.dispose();
    super.dispose();
  }

  /// Ritorno sull'app: la schermata resta montata nell'IndexedStack (Piano
  /// turni in navbar è il default) e initState non riparte, quindi senza
  /// questo un foglio pubblicato sul backend mentre l'app era aperta in
  /// sottofondo non arriverebbe mai, fino a un riavvio completo.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    SharedPreferences.getInstance().then(_sincronizzaFogliDalBackend);
  }

  /// Ricarica URL e filtri salvati; se c'è un URL memorizzato parte subito
  /// il caricamento (il caso d'uso tipico è riaprire il piano del mese
  /// corrente, non incollare un link nuovo).
  Future<void> _ripristinaPreferenze() async {
    final prefs = await SharedPreferences.getInstance();
    final url = prefs.getString(kPrefPianoTurniUrl);
    final esclusi = prefs.getStringList(kPrefPianoTurniRuoliEsclusi) ?? const [];
    final fogli = <String, String>{};
    // Archivio corrotto/assente: si riparte vuoto, non è un errore.
    try {
      final decoded = jsonDecode(prefs.getString(kPrefPianoTurniFogli) ?? '{}');
      if (decoded is Map) {
        decoded.forEach((k, v) {
          if (k is String && v is String) fogli[k] = v;
        });
      }
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _fogliSalvati = fogli;
      _fogliRimossi = (prefs.getStringList(kPrefPianoTurniFogliRimossi) ?? const []).toSet();
      _nomeCercato = prefs.getString(kPrefPianoTurniUltimaRicerca) ?? '';
      _ruoliEsclusi = esclusi
          .map((n) => RuoloPiano.values.where((r) => r.name == n).firstOrNull)
          .whereType<RuoloPiano>()
          .toSet();
      if (url != null) _urlCtrl.text = url;
    });
    if (url != null && url.isNotEmpty) {
      // Cache-first: l'ultimo piano decodificato compare subito (anche
      // offline), il download da Google lo aggiorna poi in sottofondo.
      final ultimoMese = prefs.getString(kPrefPianoTurniUltimoMese);
      final inCache =
          ultimoMese == null ? null : await leggiPianoDaCache(ultimoMese);
      if (inCache != null && mounted) {
        setState(() {
          _piano = inCache;
          _giornoSelezionato = _giornoIniziale(inCache);
        });
        await _carica(silenzioso: true);
      } else {
        await _carica();
      }
      // Utente già in possesso di un link: sincronizzazione in sottofondo
      // come sempre, non deve ritardare l'apertura del piano già suo.
      _sincronizzaFogliDalBackend(prefs);
    } else {
      // Prima apertura (nessun link mai usato su questo device): sincronizza
      // SUBITO — non in sottofondo — dal backend condiviso e, se il foglio
      // del mese corrente è tra quelli pubblicati dall'associazione, lo apre
      // da solo invece di lasciare l'utente davanti al form vuoto da
      // compilare a mano.
      await _sincronizzaFogliDalBackend(prefs);
      if (!mounted) return;
      final chiaveOggi = _chiaveMeseCorrente();
      if (_fogliSalvati.containsKey(chiaveOggi)) {
        await _apriFoglioSalvato(chiaveOggi);
      } else {
        // Nessun link trovato per il mese corrente: non necessariamente un
        // problema di rete, il server potrebbe semplicemente non avere ancora
        // quel mese (l'associazione potrebbe non averlo ancora pubblicato).
        // Non c'è modo semplice di distinguere i due casi da qui (la sync è
        // silenziosa di proposito, vedi _sincronizzaFogliDalBackend), quindi
        // un unico messaggio generico copre entrambi.
        setState(() => _messaggioPrimoAvvio =
            'Nessun foglio trovato automaticamente per ${_etichettaMese(chiaveOggi)}. '
            'Incolla qui il link, oppure riprova più tardi se l\'associazione non '
            "l'ha ancora pubblicato.");
      }
    }
  }

  /// Scarica in sottofondo i fogli salvati sul backend condiviso (pagina
  /// admin) e li aggiunge all'archivio locale, se l'impostazione
  /// "Sincronizza fogli turni" è attiva (default sì, vedi CLAUDE.md e
  /// Impostazioni → Backend condiviso). Best-effort come il geocoding degli
  /// ospedali: nessun errore in UI, un server irraggiungibile o
  /// l'endpoint assente su un backend vecchio non deve disturbare l'apertura
  /// dello strumento. Merge additivo: aggiunge solo le chiavi ("aaaa-mm")
  /// non ancora presenti localmente, senza toccare un link che l'utente ha
  /// già incollato/verificato per quel mese — evita che il backend sovrascriva
  /// silenziosamente un URL già in uso.
  /// Restituisce quanti fogli nuovi sono arrivati. Con [manuale] (pulsante
  /// Ricarica) un errore viene rilanciato invece che ingoiato: lì l'utente
  /// ha chiesto un aggiornamento e deve sapere se il server non risponde —
  /// un fallimento sempre silenzioso aveva nascosto un certificato HTTPS
  /// incompleto sul server, vedi CLAUDE.md.
  Future<int> _sincronizzaFogliDalBackend(SharedPreferences prefs,
      {bool manuale = false}) async {
    if (!(prefs.getBool(kPrefSyncFogliAttivo) ?? true)) return 0;
    // Senza account niente richiesta, nemmeno a mano: il backend dà i fogli
    // solo a chi ha fatto l'accesso (dalla 1.31.0), gli altri incollano il
    // link come prima.
    final token = prefs.getString(kPrefAccountToken);
    if (token == null) return 0;
    final baseUrl = prefs.getString(kPrefBackendUrl) ?? kBackendUrlDefault;
    try {
      final remoti = await BackendApi(baseUrl: baseUrl).getFogli(token);
      if (!mounted || remoti.isEmpty) return 0;
      final nuovi = {
        for (final entry in remoti.entries)
          if (!_fogliSalvati.containsKey(entry.key) && !_fogliRimossi.contains(entry.key))
            entry.key: entry.value
      };
      if (nuovi.isEmpty) return 0;
      setState(() => _fogliSalvati = {..._fogliSalvati, ...nuovi});
      await _salvaFogli();
      return nuovi.length;
    } catch (_) {
      // Automatica: silenziosa, best-effort, non un'azione richiesta
      // esplicitamente dall'utente in questo momento.
      if (manuale) rethrow;
      return 0;
    }
  }

  /// Pulsante Ricarica: oltre al piano aperto riscarica anche l'elenco dei
  /// fogli dal backend, così un mese appena pubblicato compare senza
  /// riavviare l'app. Esito della sincronizzazione in snackbar solo se dice
  /// qualcosa (fogli nuovi o errore); il caricamento del piano procede in
  /// ogni caso, il foglio Google non dipende dal backend.
  Future<void> _ricaricaTutto() async {
    final messenger = ScaffoldMessenger.of(context);
    final prefs = await SharedPreferences.getInstance();
    try {
      final nuovi = await _sincronizzaFogliDalBackend(prefs, manuale: true);
      if (nuovi > 0) {
        messenger.showSnackBar(SnackBar(
            content: Text(nuovi == 1
                ? '1 nuovo foglio dal server.'
                : '$nuovi nuovi fogli dal server.')));
      }
    } catch (e) {
      messenger.showSnackBar(SnackBar(
          content: Text("Impossibile aggiornare l'elenco dei fogli dal server: $e")));
    }
    await _carica();
  }

  /// Giorno selezionato all'apertura di un piano: oggi se è il mese
  /// corrente, altrimenti il 1°.
  static int _giornoIniziale(PianoMensile piano) {
    final oggi = DateTime.now();
    return (oggi.year == piano.anno && oggi.month == piano.mese) ? oggi.day : 1;
  }

  Future<void> _salvaFogli() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(kPrefPianoTurniFogli, jsonEncode(_fogliSalvati));
  }

  /// Formato comune delle chiavi archivio: "2026-07" (ordinabile come testo,
  /// come l'anno-mese ISO).
  static String _formattaChiave(int anno, int mese) =>
      '$anno-${mese.toString().padLeft(2, '0')}';

  /// Chiave archivio del piano caricato.
  static String _chiaveMese(PianoMensile piano) =>
      _formattaChiave(piano.anno, piano.mese);

  /// Chiave archivio del mese corrente: per l'apertura automatica al primo
  /// avvio (vedi _ripristinaPreferenze), quando non c'è ancora nessun piano
  /// caricato da cui leggere anno/mese.
  static String _chiaveMeseCorrente() {
    final oggi = DateTime.now();
    return _formattaChiave(oggi.year, oggi.month);
  }

  /// Chiave archivio del mese a distanza [delta] (±1) da quello del piano
  /// caricato, per i pulsanti "mese precedente"/"mese successivo".
  static String _chiaveMeseOffset(PianoMensile piano, int delta) {
    final data = DateTime(piano.anno, piano.mese + delta, 1);
    return _formattaChiave(data.year, data.month);
  }

  /// Etichetta leggibile di una chiave archivio: "2026-07" → "Luglio 2026".
  String _etichettaMese(String chiave) {
    final parti = chiave.split('-');
    final mese = int.tryParse(parti.length == 2 ? parti[1] : '');
    if (parti.length != 2 || mese == null || mese < 1 || mese > 12) return chiave;
    return '${kMesiItaliani[mese - 1]} ${parti[0]}';
  }

  /// Id del foglio da un link Google Sheets, o dal solo id incollato nudo.
  String? _estraiSheetId(String input) {
    final match = RegExp(r'/d/([a-zA-Z0-9_-]+)').firstMatch(input);
    if (match != null) return match.group(1);
    if (RegExp(r'^[a-zA-Z0-9_-]{25,}$').hasMatch(input)) return input;
    return null;
  }

  /// Scarica e decodifica il foglio. Con [silenzioso] niente spinner: il
  /// piano già a schermo (dalla cache) resta visibile finché non arrivano i
  /// dati freschi, e un errore accende solo l'icona di avviso accanto al
  /// mese invece di svuotare la schermata.
  Future<void> _carica({bool silenzioso = false}) async {
    final input = _urlCtrl.text.trim();
    final sheetId = _estraiSheetId(input);
    if (sheetId == null) {
      setState(() => _errore = 'Link non valido: incolla il link del foglio Google Sheets.');
      return;
    }
    setState(() {
      if (!silenzioso) _loading = true;
      _errore = null;
      // Un tentativo di caricamento vero e proprio (manuale o su un foglio
      // salvato) rende irrilevante il messaggio del solo primo avvio.
      _messaggioPrimoAvvio = null;
    });
    try {
      // Stesso trucco del tool HTML: l'endpoint export del foglio restituisce
      // l'XLSX completo senza bisogno di API key (foglio condiviso con link).
      final resp = await http
          .get(Uri.parse(
              'https://docs.google.com/spreadsheets/d/$sheetId/export?format=xlsx'))
          .timeout(const Duration(seconds: 20));
      if (resp.statusCode != 200) {
        throw FormatException(
            'Il server ha risposto ${resp.statusCode}: verifica che il foglio '
            'sia condiviso ("chiunque abbia il link").');
      }
      // compute(): il decode dell'XLSX (~30 schede) bloccherebbe la UI.
      final piano = await compute(parsePianoMensile, resp.bodyBytes);
      final chiave = _chiaveMese(piano);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(kPrefPianoTurniUrl, input);
      await prefs.setString(kPrefPianoTurniUltimoMese, chiave);
      // Cache su file: alla prossima apertura questo piano compare subito.
      await salvaPianoInCache(chiave, piano);
      if (!mounted) return;
      // Se nel frattempo l'utente ha svuotato/cambiato il campo URL (es.
      // "Cambia foglio" premuto durante un refresh silenzioso in corso), non
      // sovrascrivere lo stato: sta componendo un input diverso, non vuole
      // ritrovarsi il piano appena scaricato al posto del form vuoto.
      if (_urlCtrl.text.trim() != input) return;
      setState(() {
        // Aggiornamento in sottofondo dello stesso mese: il giorno che
        // l'utente sta guardando non va resettato sotto le sue dita.
        final stessoMese = _piano != null &&
            _piano!.anno == piano.anno &&
            _piano!.mese == piano.mese;
        _piano = piano;
        // Il foglio viene archiviato sotto il suo mese (letto da B2, non
        // dall'input dell'utente): ricaricare lo stesso mese aggiorna la
        // voce invece di duplicarla, come lo storico del tool HTML.
        _fogliSalvati[chiave] = input;
        if (!(silenzioso && stessoMese)) {
          _giornoSelezionato = _giornoIniziale(piano);
        }
      });
      await _salvaFogli();
    } on TimeoutException {
      if (mounted) {
        setState(() => _errore = 'Il download del foglio è scaduto (timeout). Riprova.');
      }
    } on FormatException catch (e) {
      if (mounted) setState(() => _errore = e.message);
    } catch (e) {
      if (mounted) setState(() => _errore = 'Caricamento fallito: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Apre un foglio salvato: se il suo piano è già in cache compare subito
  /// e il download aggiorna in sottofondo, altrimenti caricamento normale.
  Future<void> _apriFoglioSalvato(String chiave) async {
    _urlCtrl.text = _fogliSalvati[chiave]!;
    final inCache = await leggiPianoDaCache(chiave);
    if (inCache != null && mounted) {
      setState(() {
        _piano = inCache;
        _errore = null;
        _giornoSelezionato = _giornoIniziale(inCache);
      });
      await _carica(silenzioso: true);
    } else {
      await _carica();
    }
  }

  /// Apre la ricerca per nome; se l'utente tocca un risultato, il calendario
  /// salta a quel giorno (la ricerca restituisce il giorno via pop). Al
  /// ritorno si rilegge comunque l'ultima ricerca persistita, così i
  /// segnalini sul calendario seguono il nome appena cercato (o spariscono
  /// se il campo è stato svuotato di proposito).
  Future<void> _cercaVolontario() async {
    final giorno = await Navigator.push<int>(
      context,
      MaterialPageRoute(builder: (_) => _RicercaVolontarioScreen(piano: _piano!)),
    );
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() {
      _nomeCercato = prefs.getString(kPrefPianoTurniUltimaRicerca) ?? '';
      if (giorno != null) _giornoSelezionato = giorno;
    });
  }

  void _toggleRuolo(RuoloPiano ruolo) {
    setState(() {
      if (!_ruoliEsclusi.remove(ruolo)) _ruoliEsclusi.add(ruolo);
    });
    SharedPreferences.getInstance().then((prefs) => prefs.setStringList(
        kPrefPianoTurniRuoliEsclusi, _ruoliEsclusi.map((r) => r.name).toList()));
  }

  @override
  Widget build(BuildContext context) {
    // Cognome inserito nel primo passo del tutorial: questa schermata è
    // quasi certamente già montata (IndexedStack) con _nomeCercato ancora
    // vuoto da initState, il tutorial avanza indipendentemente da lei — si
    // applica qui il valore nuovo (confrontato con l'ultimo già gestito,
    // non con la sua sola presenza: nomeDalTutorial resta non-null per il
    // resto della sessione). setState va in un postFrameCallback perché
    // build() non può richiamarlo su se stesso.
    final nomeTutorial = context.watch<TutorialProvider>().nomeDalTutorial;
    if (nomeTutorial != null && nomeTutorial != _ultimoNomeTutorialApplicato) {
      _ultimoNomeTutorialApplicato = nomeTutorial;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() => _nomeCercato = nomeTutorial);
      });
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Piano turni'),
        actions: [
          if (_piano != null && !_loading) ..._azioniAppBar(context),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _piano == null
              ? _form()
              : _calendario(_piano!),
    );
  }

  /// Azioni dell'AppBar a piano caricato: fuori resta solo il filtro ruoli,
  /// tutto il resto sta nel menù ⋮ su qualsiasi schermo. Con sei icone il
  /// titolo finiva troncato sul telefono, e l'utente ha preferito un'unica
  /// AppBar uguale ovunque a una che cambia con la larghezza.
  List<Widget> _azioniAppBar(BuildContext context) {
    final voci = [
      _AzionePiano(Icons.person_search, 'Cerca volontario', _cercaVolontario),
      if (_fogliSalvati.length > 1)
        _AzionePiano(Icons.history, 'Fogli salvati', _apriFogliSalvati),
      _AzionePiano(Icons.open_in_new, 'Apri il foglio nel browser', _apriFoglioNelBrowser),
      _AzionePiano(Icons.edit_outlined, 'Cambia foglio', _cambiaFoglio),
      _AzionePiano(Icons.refresh, 'Ricarica', _ricaricaTutto),
    ];
    return [
      _menuFiltriRuoli(),
      PopupMenuButton<_AzionePiano>(
        tooltip: 'Altre azioni',
        onSelected: (azione) => azione.onPressed(),
        itemBuilder: (_) => [
          for (final azione in voci)
            PopupMenuItem(
              value: azione,
              child: Row(
                children: [
                  Icon(azione.icona, size: 20, color: coloreTesto(context, 0.7)),
                  const SizedBox(width: 12),
                  Text(azione.etichetta),
                ],
              ),
            ),
        ],
      ),
    ];
  }

  /// Campo URL svuotato: qui si arriva per incollare il foglio di
  /// un mese nuovo, e il link vecchio andrebbe comunque cancellato
  /// a mano (i mesi già caricati restano nei Fogli salvati).
  void _cambiaFoglio() => setState(() {
        _urlCtrl.clear();
        _piano = null;
      });

  // ---------------------------------------------------------------------
  // Form iniziale (nessun piano caricato)
  // ---------------------------------------------------------------------

  Widget _form() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        // Solo dal tentativo automatico al primo avvio (vedi
        // _ripristinaPreferenze): informativo, non un errore di caricamento
        // (icona/colore neutri, non kPrimary) — il server può essere
        // irraggiungibile o non avere ancora quel mese, non è detto che
        // qualcosa sia "andato storto".
        if (_messaggioPrimoAvvio != null) ...[
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: coloreTesto(context).withValues(alpha: 0.06),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.info_outline, size: 16, color: coloreTesto(context, 0.54)),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(_messaggioPrimoAvvio!,
                      style: TextStyle(color: coloreTesto(context, 0.7), fontSize: 13)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        Text(
          'Incolla il link del foglio Google dei turni del mese '
          '(condiviso con "chiunque abbia il link").',
          style: TextStyle(color: coloreTesto(context, 0.7), fontSize: 13),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _urlCtrl,
          keyboardType: TextInputType.url,
          decoration: const InputDecoration(
            labelText: 'Link foglio Google Sheets',
            hintText: 'https://docs.google.com/spreadsheets/d/...',
          ),
          onSubmitted: (_) => _carica(),
        ),
        const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: FilledButton.icon(
            onPressed: _carica,
            icon: const Icon(Icons.download, size: 18),
            label: const Text('Carica piano'),
            style: FilledButton.styleFrom(backgroundColor: kPrimary),
          ),
        ),
        if (_errore != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(_errore!, style: const TextStyle(color: kPrimary, fontSize: 13)),
          ),
        // Fogli già usati: un tap ricarica il mese senza re-incollare il link.
        if (_fogliSalvati.isNotEmpty) ...[
          const Padding(
            padding: EdgeInsets.only(top: 20, bottom: 4),
            child: Text('Fogli salvati',
                style: TextStyle(color: kPrimary, fontWeight: FontWeight.w600, fontSize: 14)),
          ),
          for (final chiave in _chiaviOrdinate()) _tileFoglioSalvato(chiave),
        ],
      ],
    );
  }

  /// Chiavi archivio dal mese più recente: "2026-07" ordina come testo.
  List<String> _chiaviOrdinate() =>
      _fogliSalvati.keys.toList()..sort((a, b) => b.compareTo(a));

  /// Copia il link di un foglio negli appunti: serve per condividerlo o
  /// riaprirlo nel browser senza doverlo recuperare dal foglio Google.
  Future<void> _copiaLink(String url) async {
    await Clipboard.setData(ClipboardData(text: url));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Link copiato negli appunti')));
    }
  }

  Widget _tileFoglioSalvato(String chiave) {
    final caricato =
        _piano != null && chiave == _chiaveMese(_piano!);
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        dense: true,
        leading: Icon(Icons.table_chart_outlined,
            color: caricato ? kPrimary : coloreTesto(context, 0.54), size: 20),
        title: Text(_etichettaMese(chiave)),
        subtitle: caricato
            ? const Text('Caricato', style: TextStyle(color: kPrimary, fontSize: 11))
            : null,
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            IconButton(
              icon: Icon(Icons.copy_outlined, color: coloreTesto(context, 0.38), size: 20),
              tooltip: 'Copia link',
              onPressed: () => _copiaLink(_fogliSalvati[chiave]!),
            ),
            IconButton(
              icon: Icon(Icons.delete_outline, color: coloreTesto(context, 0.38), size: 20),
              tooltip: 'Rimuovi dai salvati',
              onPressed: () => _eliminaFoglio(chiave),
            ),
          ],
        ),
        onTap: () => _apriFoglioSalvato(chiave),
      ),
    );
  }

  void _eliminaFoglio(String chiave) {
    // Si elimina solo il link salvato, non il foglio Google: niente conferma.
    setState(() {
      _fogliSalvati.remove(chiave);
      _fogliRimossi.add(chiave);
    });
    _salvaFogli();
    SharedPreferences.getInstance().then(
        (prefs) => prefs.setStringList(kPrefPianoTurniFogliRimossi, _fogliRimossi.toList()));
    // Senza il link il piano non è più raggiungibile: la sua cache è inutile.
    eliminaPianoDaCache(chiave);
  }

  /// Apre il link del foglio (quello incollato dall'utente, non l'endpoint
  /// export usato internamente per scaricare l'XLSX) nel browser esterno:
  /// serve a chi vuole guardare/modificare il foglio Google direttamente,
  /// non solo consultare il piano già decodificato nell'app.
  Future<void> _apriFoglioNelBrowser() async {
    final url = _urlCtrl.text.trim();
    if (url.isEmpty) return;
    final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    if (!ok && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Impossibile aprire il link.')),
      );
    }
  }

  /// Bottom sheet coi mesi salvati, per cambiare foglio senza passare dal form.
  void _apriFogliSalvati() {
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.all(16),
          children: [
            const Padding(
              padding: EdgeInsets.only(bottom: 8),
              child: Text('Fogli salvati',
                  style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
            ),
            for (final chiave in _chiaviOrdinate())
              ListTile(
                dense: true,
                leading: Icon(Icons.table_chart_outlined,
                    color: _piano != null && chiave == _chiaveMese(_piano!)
                        ? kPrimary
                        : coloreTesto(context, 0.54),
                    size: 20),
                title: Text(_etichettaMese(chiave)),
                onTap: () {
                  Navigator.pop(ctx);
                  _apriFoglioSalvato(chiave);
                },
              ),
          ],
        ),
      ),
    );
  }

  // ---------------------------------------------------------------------
  // Calendario
  // ---------------------------------------------------------------------

  Widget _calendario(PianoMensile piano) {
    final slotsGiorno = piano.delGiorno(_giornoSelezionato);
    final buchiGiorno =
        piano.buchiDelGiorno(_giornoSelezionato, ruoliEsclusi: _ruoliEsclusi);
    // Giorni in cui il nome dell'ultima ricerca è in servizio: segnalino in
    // cella. giorniInServizio (non cercaNome): un titolare sostituito quel
    // giorno non lavora e non va segnato. Ricalcolato a ogni build: scandisce
    // una lista già in memoria, non vale una cache.
    final giorniConNome = piano.giorniInServizio(_nomeCercato);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(4, 6, 4, 0),
          child: Row(
            children: [
              _pulsanteMese(piano, -1, Icons.chevron_left, 'Mese precedente'),
              Expanded(
                child: Center(
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '${kMesiItaliani[piano.mese - 1]} ${piano.anno}',
                        style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
                      ),
                      if (_errore != null) ...[
                        const SizedBox(width: 6),
                        const Icon(Icons.warning_amber, size: 16, color: kPrimary),
                      ],
                    ],
                  ),
                ),
              ),
              _pulsanteMese(piano, 1, Icons.chevron_right, 'Mese successivo'),
            ],
          ),
        ),
        _legenda(),
        _rigaGiorniSettimana(),
        _griglia(piano, giorniConNome),
        const Divider(height: 1),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
          child: Row(
            children: [
              Text(
                '$_giornoSelezionato ${kMesiItaliani[piano.mese - 1]}',
                style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
              ),
              const SizedBox(width: 8),
              Text(
                buchiGiorno.isEmpty
                    ? 'nessun buco'
                    : (buchiGiorno.length == 1 ? '1 buco' : '${buchiGiorno.length} buchi'),
                style: TextStyle(
                  color: buchiGiorno.isEmpty ? coloreTesto(context, 0.54) : kPrimary,
                  fontSize: 13,
                  fontWeight: buchiGiorno.isEmpty ? FontWeight.normal : FontWeight.w600,
                ),
              ),
              // Blocco senza titolo nel foglio: va detto anche qui, i buchi
              // non lo contano.
              if (slotsGiorno.any((s) => s.senzaTitolo))
                const Text(
                  ' · da sistemare',
                  style: TextStyle(
                      color: kPrimary, fontSize: 13, fontWeight: FontWeight.w600),
                ),
            ],
          ),
        ),
        Expanded(
          child: slotsGiorno.isEmpty
              ? Center(
                  child: Text(
                    'Nessun dato per questo giorno',
                    style: TextStyle(color: coloreTesto(context, 0.38), fontSize: 13),
                  ),
                )
              : _dettaglioGiorno(slotsGiorno),
        ),
      ],
    );
  }

  /// Pulsante per saltare al mese precedente/successivo ([delta] = ±1 mese
  /// rispetto al piano mostrato). Abilitato solo se il suo foglio è tra
  /// quelli salvati: a differenza di una normale paginazione, ogni mese ha
  /// un proprio link Google Sheets (vedi CLAUDE.md) — senza un URL noto per
  /// quel mese non c'è nulla da scaricare, quindi il pulsante resta
  /// disabilitato invece di tentare un caricamento destinato a fallire.
  Widget _pulsanteMese(PianoMensile piano, int delta, IconData icon, String etichetta) {
    final chiave = _chiaveMeseOffset(piano, delta);
    final disponibile = _fogliSalvati.containsKey(chiave);
    return IconButton(
      icon: Icon(icon, color: disponibile ? coloreTesto(context, 0.7) : coloreTesto(context, 0.24)),
      tooltip: disponibile
          ? '$etichetta (${_etichettaMese(chiave)})'
          : '$etichetta — nessun foglio salvato',
      visualDensity: VisualDensity.compact,
      onPressed: disponibile ? () => _apriFoglioSalvato(chiave) : null,
    );
  }

  /// Filtro ruoli come icona nell'AppBar con menù a tendina: deselezionare
  /// un ruolo lo esclude dal conteggio buchi (pallini e contatore), non dal
  /// dettaglio equipaggio. Prima erano FilterChip in una riga sopra il
  /// calendario: l'utente li voleva in alto, vicino alle altre icone, e la
  /// riga liberata va alla griglia. MenuAnchor + CheckboxMenuButton (non
  /// PopupMenuButton come nelle liste turni/assistenze) perché lì il filtro
  /// è una scelta sola, qui si spuntano più ruoli di fila: con
  /// closeOnActivate: false il menù resta aperto a ogni spunta.
  /// L'icona diventa kPrimary quando almeno un ruolo è escluso: col menù
  /// chiuso è l'unico segno che il conteggio buchi è filtrato.
  Widget _menuFiltriRuoli() {
    return MenuAnchor(
      menuChildren: [
        // Niente voce per gli aggiuntivi: non sono mai un buco, il
        // filtro non cambierebbe nulla.
        for (final ruolo in RuoloPiano.values.where((r) => r != RuoloPiano.aggiuntivo))
          CheckboxMenuButton(
            value: !_ruoliEsclusi.contains(ruolo),
            closeOnActivate: false,
            onChanged: (_) => _toggleRuolo(ruolo),
            child: Text(ruolo.etichetta),
          ),
      ],
      builder: (context, controller, _) => IconButton(
        icon: Icon(
          Icons.filter_list,
          color: _ruoliEsclusi.isEmpty ? coloreTesto(context, 0.7) : kPrimary,
        ),
        tooltip: 'Ruoli da contare nei buchi',
        onPressed: () => controller.isOpen ? controller.close() : controller.open(),
      ),
    );
  }

  /// Il mese ha almeno un turno grigio, cioè senza mattina/pomeriggio/
  /// sera/notte nel foglio (assistenze e gettoni esclusi: hanno già il loro
  /// colore).
  bool _haTurniSenzaFascia() {
    final piano = _piano;
    if (piano == null) return false;
    for (var g = 1; g <= piano.giorniNelMese; g++) {
      if (piano.delGiorno(g).any(
          (s) => !s.assistenza && _parola(s) == null)) {
        return true;
      }
    }
    return false;
  }

  /// Il mese ha almeno un blocco con i nomi ma senza titolo nel foglio.
  bool _haBlocchiDaSistemare() {
    final piano = _piano;
    if (piano == null) return false;
    for (var g = 1; g <= piano.giorniNelMese; g++) {
      if (piano.delGiorno(g).any((s) => s.senzaTitolo)) return true;
    }
    return false;
  }

  Widget _legenda() {
    Widget voce(Color colore, String testo) => Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 7,
              height: 7,
              decoration: BoxDecoration(shape: BoxShape.circle, color: colore),
            ),
            const SizedBox(width: 3),
            Text(testo, style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 10)),
          ],
        );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 2),
      child: Wrap(
        spacing: 10,
        children: [
          voce(_coloriParola[_Parola.mattina]!, 'Mattina'),
          voce(_coloriParola[_Parola.pomeriggio]!, 'Pomeriggio'),
          voce(_coloriParola[_Parola.sera]!, 'Sera'),
          voce(_coloriParola[_Parola.notte]!, 'Notte'),
          // Il grigio solo nei mesi che hanno turni senza fascia nel foglio:
          // negli altri sarebbe una voce che non corrisponde a nulla.
          if (_haTurniSenzaFascia()) voce(_coloreAltro, 'Altro'),
          voce(_coloreAssistenza, 'Assist./Gettone'),
          // Blocchi con i nomi ma senza titolo nel foglio: la voce spiega il
          // triangolo nell'angolo dei giorni.
          if (_haBlocchiDaSistemare())
            const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.warning_amber, size: 10, color: kPrimary),
                SizedBox(width: 2),
                Text('Da sistemare', style: TextStyle(color: kPrimary, fontSize: 10)),
              ],
            ),
          // Voce col nome cercato: dice a colpo d'occhio di chi sono i
          // segnalini persona (che possono restare da una sessione passata).
          if (_nomeCercato.trim().isNotEmpty)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.person, size: 10, color: _coloreNomeCercato),
                const SizedBox(width: 2),
                Text(_nomeCercato.trim(),
                    style: const TextStyle(color: _coloreNomeCercato, fontSize: 10)),
              ],
            ),
          // Accanto al nome cercato: i turni esportati sono proprio quelli
          // dei segnalini persona di questa legenda.
          if (_nomeCercato.trim().isNotEmpty)
            // Solo icona (scelta dell'utente), la spiegazione è nel tooltip.
            Tooltip(
              message: 'Aggiungi i miei turni al calendario',
              child: InkWell(
                onTap: _aggiungiTuttiAlCalendario,
                borderRadius: BorderRadius.circular(4),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 2),
                  child: Icon(Icons.edit_calendar_outlined,
                      size: 16, color: _coloreNomeCercato),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _rigaGiorniSettimana() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      child: Row(
        children: [
          for (final g in kGiorniSettimanaIt)
            Expanded(
              child: Center(
                child: Text(
                  g,
                  style: TextStyle(
                      color: coloreTesto(context, 0.38), fontSize: 11, fontWeight: FontWeight.w600),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _griglia(PianoMensile piano, Set<int> giorniConNome) {
    // Stessa geometria di CalendarioTurni: settimana dal lunedì, offset =
    // celle vuote prima del giorno 1.
    final offset = DateTime(piano.anno, piano.mese, 1).weekday - 1;
    final giorni = piano.giorniNelMese;
    final settimane = ((offset + giorni) / 7).ceil();

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8),
      child: Column(
        children: [
          for (int s = 0; s < settimane; s++)
            Row(
              children: [
                for (int g = 0; g < 7; g++)
                  _cella(piano, s * 7 + g - offset + 1, giorniConNome),
              ],
            ),
        ],
      ),
    );
  }

  Widget _cella(PianoMensile piano, int giorno, Set<int> giorniConNome) {
    if (giorno < 1 || giorno > piano.giorniNelMese) {
      // Fuori mese: cella vuota (qui non esistono dati dei mesi adiacenti).
      return const Expanded(child: SizedBox(height: 44));
    }
    final slots = piano.delGiorno(giorno);
    final buchi = piano.buchiDelGiorno(giorno, ruoliEsclusi: _ruoliEsclusi);
    final selezionato = giorno == _giornoSelezionato;
    final oggi = DateTime.now();
    final isOggi =
        oggi.year == piano.anno && oggi.month == piano.mese && oggi.day == giorno;

    return Expanded(
      child: InkWell(
        onTap: () => setState(() => _giornoSelezionato = giorno),
        borderRadius: BorderRadius.circular(8),
        child: Container(
          height: 44,
          margin: const EdgeInsets.all(1),
          decoration: BoxDecoration(
            color: selezionato ? kPrimary.withValues(alpha: 0.18) : null,
            borderRadius: BorderRadius.circular(8),
            border: selezionato
                ? Border.all(color: kPrimary)
                : (isOggi ? Border.all(color: coloreTesto(context, 0.24)) : null),
          ),
          child: Stack(
            children: [
              Positioned.fill(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      '$giorno',
                      style: TextStyle(
                        fontSize: 13,
                        // Giorno senza scheda nel foglio: numero attenuato, così i
                        // giorni "senza dati" non sembrano giorni senza buchi.
                        color: slots.isEmpty
                            ? coloreTesto(context, 0.24)
                            : (isOggi ? kPrimary : coloreTesto(context)),
                        fontWeight:
                            selezionato || isOggi ? FontWeight.bold : FontWeight.normal,
                      ),
                    ),
                    SizedBox(
                      height: 8,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          for (final b in buchi.take(4))
                            Container(
                              width: 5,
                              height: 5,
                              margin: const EdgeInsets.symmetric(horizontal: 1),
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: _colorePerSlot(b),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              // Segnalino persona nell'angolo: il nome cercato è di turno
              // questo giorno. Nell'angolo e non tra i pallini dei buchi,
              // che hanno un altro significato (ruoli scoperti).
              if (giorniConNome.contains(giorno))
                const Positioned(
                  top: 2,
                  right: 3,
                  child: Icon(Icons.person, size: 9, color: _coloreNomeCercato),
                ),
              // Nell'altro angolo: un blocco senza titolo nel foglio, da
              // sistemare (i pallini dei buchi non lo contano).
              if (piano.delGiorno(giorno).any((s) => s.senzaTitolo))
                const Positioned(
                  top: 2,
                  left: 3,
                  child: Icon(Icons.warning_amber, size: 9, color: kPrimary),
                ),
            ],
          ),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------------
  // Dettaglio del giorno: equipaggi blocco per blocco
  // ---------------------------------------------------------------------

  Widget _dettaglioGiorno(List<SlotPiano> slots) {
    // Una card per blocco: H24 e H12 separati e ogni fascia con la propria
    // card, nella sequenza richiesta esplicitamente dall'utente:
    // H24 mattina, H24 pomeriggio, centralino di giorno, H12 mattina,
    // H12 pomeriggio, H24 sera, H24 notte, centralino di sera, assistenze,
    // gettoni, altro. A parità resta l'ordine del foglio (sort decorato con
    // l'indice: List.sort non è stabile).
    final blocchi = <int, List<SlotPiano>>{};
    for (final s in slots) {
      blocchi.putIfAbsent(s.blocco, () => []).add(s);
    }
    final ordinati = List.of(blocchi.values.indexed)
      ..sort((a, b) {
        final perPriorita =
            _prioritaBlocco(a.$2).compareTo(_prioritaBlocco(b.$2));
        if (perPriorita != 0) return perPriorita;
        final perParola = _indiceParola(a.$2.first).compareTo(_indiceParola(b.$2.first));
        return perParola != 0 ? perParola : a.$1.compareTo(b.$1);
      });

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
      children: [for (final (_, gruppo) in ordinati) _cardBlocco(gruppo)],
    );
  }

  /// Posizione della parola nell'ordine mattina, pomeriggio, sera, notte;
  /// un'altra parola (o nessuna) va in fondo.
  static int _indiceParola(SlotPiano s) =>
      _parola(s)?.index ?? _Parola.values.length;

  /// Posizione della card nella sequenza voluta dall'utente; 11 = "altro",
  /// che poi si ordina per parola.
  int _prioritaBlocco(List<SlotPiano> gruppo) {
    final primo = gruppo.first;
    if (primo.ruolo == RuoloPiano.centralino) {
      // Il blocco diurno del centralino ha gli slot mattina/pomeriggio,
      // quello notturno solo la sera.
      final diGiorno = gruppo.any((s) =>
          _parola(s) == _Parola.mattina || _parola(s) == _Parola.pomeriggio);
      return diGiorno ? 2 : 7;
    }
    switch (primo.macro) {
      case 'H24':
        return switch (_parola(primo)) {
          _Parola.mattina => 0,
          _Parola.pomeriggio => 1,
          _Parola.sera => 5,
          _Parola.notte => 6,
          // Un'altra parola nel foglio (es. "CVB"): dopo la notte, perché a
          // parità di priorità l'ordine per parola la mette in fondo.
          null => 6,
        };
      case 'H12':
        return switch (_parola(primo)) {
          _Parola.mattina => 3,
          _Parola.pomeriggio => 4,
          // Non nell'elenco richiesto: un H12 serale/notturno resta comunque
          // un equipaggio di emergenza, quindi subito dopo il centralino
          // serale e prima di assistenze/gettoni.
          _Parola.sera || _Parola.notte || null => 8,
        };
      case 'ASSISTENZA':
        return 9;
      case 'GETTONE':
        return 10;
    }
    return 11;
  }

  String _titoloBlocco(List<SlotPiano> gruppo) {
    final primo = gruppo.first;
    if (primo.ruolo == RuoloPiano.centralino) return 'Centralino';
    if (primo.macro == 'ASSISTENZA') return 'Assistenza';
    if (primo.macro == 'GETTONE') return 'Gettone';
    if (primo.senzaTitolo) return _conFascia('Senza titolo', primo);
    return _conFascia(primo.macro, primo);
  }

  /// Etichetta tra parentesi nel titolo dell'evento: per i turni ordinari
  /// (H12/H24) il turno com'è scritto nel foglio ("CVS (SERA)",
  /// "CVS (CVB)"), "centralino"/"gettone"/"assistenza" per i rispettivi
  /// blocchi, "altro" come fallback. Il centralino va controllato prima
  /// della macro: il parser gli assegna macro H24, e senza il check finirebbe
  /// etichettato col turno.
  static String _etichettaEvento(SlotPiano primo) {
    if (primo.ruolo == RuoloPiano.centralino) return 'centralino';
    if (primo.macro == 'GETTONE') return 'gettone';
    if (primo.macro == 'ASSISTENZA') return 'assistenza';
    if (primo.macro == 'H12' || primo.macro == 'H24') {
      return primo.descrizione.isEmpty ? 'altro' : primo.descrizione;
    }
    return 'altro';
  }

  /// Su Android/iOS apre l'editor eventi del calendario di sistema
  /// precompilato col blocco: titolo "CVS (fascia)" e data/orario letti dal
  /// foglio (notte a cavallo di mezzanotte inclusa); niente descrizione, per
  /// scelta dell'utente. Si passa dall'intent di inserimento, non dalla
  /// scrittura diretta: nessun permesso runtime e l'utente conferma/ritocca
  /// l'evento nella sua app calendario. Per lo stesso motivo il colore
  /// dell'evento non è impostabile da qui: l'intent Android non lo prevede,
  /// l'evento prende il colore del calendario su cui viene salvato.
  /// Su desktop/web (add_2_calendar non ha né canale nativo né
  /// implementazione browser) si genera invece un file .ics standard: vedi
  /// `_eventoIcs`.
  Future<void> _aggiungiAlCalendario(List<SlotPiano> gruppo) async {
    final intervallo = _piano!.intervalloEvento(gruppo.first);
    if (intervallo == null) return; // il pulsante non compare senza orario
    final (inizio, fine) = intervallo;
    final titolo = 'CVS (${_etichettaEvento(gruppo.first)})';

    if (isMobile) {
      final ok = await Add2Calendar.addEvent2Cal(Event(
        title: titolo,
        startDate: inizio,
        endDate: fine,
      ));
      if (!ok && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Nessuna app calendario trovata sul dispositivo')));
      }
      return;
    }

    // Desktop/web: file .ics — "Salva come" su desktop; sul web download, o
    // su iOS passaggio dal backend per "Aggiungi al calendario" (vedi
    // salvaCalendarioPiattaforma). Sul web nessuna snackbar: l'esito lo
    // mostra il browser (download o foglio del calendario), e "salvato"
    // comparirebbe anche quando il browser non ha fatto nulla.
    try {
      final ics = generaIcs([EventoCalendario(titolo, inizio, fine)]);
      // L'etichetta può venire dal foglio ("CVB", ma anche testo con spazi
      // o "/"): nel nome del file solo lettere, cifre, "_" e "-".
      final etichettaFile = _etichettaEvento(gruppo.first)
          .replaceAll(RegExp(r'[^A-Za-z0-9_-]+'), '_');
      final nomeFile = 'cvs_${dateToIso(inizio)}_$etichettaFile.ics';
      final path = await salvaCalendarioPiattaforma(
          ics, nomeFile, 'Evento calendario AmbuTurni',
          backendUrl: await _backendUrl());
      if (mounted && !kIsWeb) {
        final msg = path != null ? 'File calendario salvato.' : 'Salvataggio annullato.';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('Errore: $e')));
      }
    }
  }

  /// Tutti i turni del mese del nome cercato in un solo file .ics: l'intent
  /// Android crea un evento alla volta, il file si importa in blocco su ogni
  /// piattaforma. Stessa regola del segnalino sul calendario
  /// (slotInServizio: un titolare sostituito non lavora) e stesso titolo
  /// "CVS (fascia)" del singolo evento. Prima del file un dialog riepiloga
  /// cosa verrà esportato: i turni senza un orario leggibile nel foglio non
  /// possono diventare eventi, e l'utente deve saperlo.
  Future<void> _aggiungiTuttiAlCalendario() async {
    final piano = _piano;
    final nome = _nomeCercato.trim();
    if (piano == null || nome.isEmpty) return;

    final eventi = <EventoCalendario>[];
    final visti = <String>{};
    var senzaOrario = 0;
    for (final slot in piano.slotInServizio(nome)) {
      final intervallo = piano.intervalloEvento(slot);
      if (intervallo == null) {
        senzaOrario++;
        continue;
      }
      final (inizio, fine) = intervallo;
      final titolo = 'CVS (${_etichettaEvento(slot)})';
      // Stesso turno su più righe dello stesso blocco: un evento solo.
      if (visti.add('$inizio|$fine|$titolo')) {
        eventi.add(EventoCalendario(titolo, inizio, fine));
      }
    }

    final messenger = ScaffoldMessenger.of(context);
    if (eventi.isEmpty) {
      messenger.showSnackBar(SnackBar(
          content: Text(senzaOrario > 0
              ? 'I turni di $nome in questo mese non hanno un orario nel foglio.'
              : 'Nessun turno di $nome in questo mese.')));
      return;
    }

    final conferma = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Aggiungi al calendario'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('${eventi.length} turni di $nome '
                  'in ${kMesiItaliani[piano.mese - 1]} ${piano.anno}:'),
              const SizedBox(height: 8),
              for (final e in eventi)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Text(
                    '${formatDate(dateToIso(e.inizio))} '
                    '${_ora(e.inizio)}-${_ora(e.fine)} · ${e.titolo}',
                    style: const TextStyle(fontSize: 13),
                  ),
                ),
              if (senzaOrario > 0) ...[
                const SizedBox(height: 8),
                Text(
                  '$senzaOrario turni esclusi: senza orario nel foglio.',
                  style: TextStyle(color: coloreTesto(ctx, 0.54), fontSize: 12),
                ),
              ],
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annulla')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Crea file')),
        ],
      ),
    );
    if (conferma != true) return;

    final ics = generaIcs(eventi);
    final nomeFile =
        'cvs_turni_${piano.anno}_${piano.mese.toString().padLeft(2, '0')}.ics';
    try {
      if (isMobile) {
        // Android: "Apri con" (ACTION_VIEW text/calendar) verso l'app
        // calendario che sa importare il file, share sheet come ripiego —
        // stesso percorso dei PDF dei comunicati.
        await apriFileBinarioPiattaforma(
            () async => Uint8List.fromList(utf8.encode(ics)), nomeFile, 'text/calendar');
        return;
      }
      final path = await salvaCalendarioPiattaforma(ics, nomeFile, 'Turni AmbuTurni',
          backendUrl: await _backendUrl());
      if (kIsWeb) return;
      messenger.showSnackBar(SnackBar(
          content: Text(path != null
              ? 'File calendario salvato: importalo nella tua app calendario.'
              : 'Salvataggio annullato.')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Errore: $e')));
    }
  }

  /// Indirizzo del backend condiviso, già normalizzato: sul web per iOS il
  /// file .ics passa da lì (vedi salvaCalendarioPiattaforma).
  Future<String> _backendUrl() async {
    final prefs = await SharedPreferences.getInstance();
    return BackendApi.normalizzaUrl(prefs.getString(kPrefBackendUrl) ?? kBackendUrlDefault);
  }

  static String _ora(DateTime d) =>
      '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

  Widget _cardBlocco(List<SlotPiano> gruppo) {
    final primo = gruppo.first;
    final colore = _colorePerSlot(primo);
    // Slot con orari diversi (centralino diurno: mattina e pomeriggio hanno
    // ciascuno il proprio intervallo): orario e pulsante calendario vanno
    // sulla riga di ogni slot, non nell'intestazione — un solo pulsante non
    // saprebbe quale dei due eventi creare.
    final orariDiversi = gruppo.map((s) => s.orario).toSet().length > 1;
    final orario = orariDiversi ? null : primo.orarioParsed;

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: colore),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _titoloBlocco(gruppo),
                        style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                      ),
                      // Nome dell'assistenza (seconda riga del blocco nel
                      // foglio) come seconda riga dell'intestazione: con più
                      // assistenze nello stesso giorno "Assistenza" da solo
                      // non dice quale sia.
                      if (primo.macro == 'ASSISTENZA' && primo.descrizione.isNotEmpty)
                        Text(
                          primo.descrizione,
                          style: TextStyle(color: coloreTesto(context, 0.7), fontSize: 12),
                        ),
                      // Nomi senza titolo né orario: forse compilato a metà
                      // o annullato, va guardato il foglio.
                      if (primo.senzaTitolo)
                        const Row(
                          children: [
                            Icon(Icons.warning_amber, size: 14, color: kPrimary),
                            SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                'Nel foglio manca il titolo del blocco: da sistemare',
                                style: TextStyle(color: kPrimary, fontSize: 12),
                              ),
                            ),
                          ],
                        ),
                    ],
                  ),
                ),
                // Pulsante note solo se almeno una riga del blocco ne ha
                // una (colonna I): le note restano fuori dalla card per non
                // allungarla, si consultano a richiesta.
                if (gruppo.any((s) => s.note.isNotEmpty))
                  IconButton(
                    icon: Icon(Icons.sticky_note_2_outlined,
                        size: 20, color: coloreTesto(context, 0.7)),
                    tooltip: 'Note',
                    visualDensity: VisualDensity.compact,
                    padding: EdgeInsets.zero,
                    onPressed: () => _mostraNote(gruppo),
                  ),
                // Orario e pulsante calendario solo se il foglio ha l'orario
                // del blocco: senza, l'evento non avrebbe inizio/fine.
                if (orario != null) ...[
                  Text(
                    primo.orario,
                    style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 12),
                  ),
                  IconButton(
                    icon: Icon(Icons.edit_calendar_outlined,
                        size: 20, color: coloreTesto(context, 0.7)),
                    tooltip: 'Aggiungi al calendario',
                    visualDensity: VisualDensity.compact,
                    padding: EdgeInsets.zero,
                    onPressed: () => _aggiungiAlCalendario(gruppo),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 8),
            // Intestazione delle due colonne del foglio (C = chi è di turno,
            // D = possibili sostituti): senza, i nomi della seconda colonna
            // sembrerebbero un secondo membro dell'equipaggio.
            Padding(
              padding: const EdgeInsets.only(bottom: 2),
              child: Row(
                children: [
                  const SizedBox(width: 90),
                  Expanded(
                    child: Text('DI TURNO',
                        style: TextStyle(color: coloreTesto(context, 0.38), fontSize: 10, fontWeight: FontWeight.w600)),
                  ),
                  Expanded(
                    child: Text('SOSTITUTI',
                        style: TextStyle(color: coloreTesto(context, 0.38), fontSize: 10, fontWeight: FontWeight.w600)),
                  ),
                ],
              ),
            ),
            for (final slot in gruppo)
              _rigaSlot(slot, calendarioInRiga: orariDiversi),
          ],
        ),
      ),
    );
  }

  /// Note del blocco in forma di tabella (una riga per ruolo con nota): il
  /// ruolo e chi è in servizio accanto alla nota dicono subito a chi si
  /// riferisce, senza dover tornare alla card. "In servizio" segue la regola
  /// di giorniInServizio: il sostituto se c'è, altrimenti il titolare.
  void _mostraNote(List<SlotPiano> gruppo) {
    final conNota = gruppo.where((s) => s.note.isNotEmpty).toList();
    final stileIntestazione = TextStyle(
        color: coloreTesto(context, 0.54), fontSize: 11, fontWeight: FontWeight.w600);
    Widget cella(Widget figlio) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4), child: figlio);
    String inServizio(SlotPiano s) =>
        s.sostituti.isNotEmpty ? s.sostituti : (s.titolare.isNotEmpty ? s.titolare : '—');

    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Note · ${_titoloBlocco(gruppo)}', style: const TextStyle(fontSize: 16)),
        content: SingleChildScrollView(
          child: Table(
            columnWidths: const {
              0: IntrinsicColumnWidth(),
              1: FlexColumnWidth(2),
              2: FlexColumnWidth(3),
            },
            border: TableBorder(
                horizontalInside: BorderSide(color: Theme.of(ctx).dividerColor)),
            children: [
              TableRow(children: [
                cella(Text('RUOLO', style: stileIntestazione)),
                cella(Text('IN SERVIZIO', style: stileIntestazione)),
                cella(Text('NOTA', style: stileIntestazione)),
              ]),
              for (final s in conNota)
                TableRow(children: [
                  cella(Text(
                      s.ruolo == RuoloPiano.centralino ? _etichettaCentralino(s) : s.ruolo.etichetta,
                      style: TextStyle(color: coloreTesto(ctx, 0.7), fontSize: 13))),
                  cella(Text(inServizio(s), style: const TextStyle(fontSize: 13))),
                  cella(Text(s.note, style: const TextStyle(fontSize: 13))),
                ]),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Chiudi')),
        ],
      ),
    );
  }

  /// True se [testo] contiene il nome dell'ultima ricerca (stesso match
  /// parziale case-insensitive di cercaNome).
  bool _matchNomeCercato(String testo) {
    final q = _nomeCercato.trim().toLowerCase();
    return q.isNotEmpty && testo.toLowerCase().contains(q);
  }

  /// Nome con l'eventuale icona persona accanto (lo stesso segnalino del
  /// calendario): individua a colpo d'occhio il nome cercato dentro le card
  /// del giorno.
  Widget _nomeConSegnalino(String testo, TextStyle stile, bool segnalino) {
    if (!segnalino) return Text(testo, style: stile);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(child: Text(testo, style: stile)),
        const SizedBox(width: 3),
        const Icon(Icons.person, size: 11, color: _coloreNomeCercato),
      ],
    );
  }

  Widget _rigaSlot(SlotPiano slot, {bool calendarioInRiga = false}) {
    // Etichetta: per il centralino il turno scritto in colonna B distingue
    // gli slot del blocco (MATTINA/POMERIGGIO), per gli altri blocchi il
    // turno è nel titolo.
    final etichetta = slot.ruolo == RuoloPiano.centralino
        ? _etichettaCentralino(slot)
        : slot.ruolo.etichetta;
    final escluso = _ruoliEsclusi.contains(slot.ruolo);

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 90,
            child: Text(etichetta,
                style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 13)),
          ),
          // Un posto libero (riga "SOC/ALL" vuota) non è un buco: finisce nel
          // ramo sotto, coi due trattini come ogni colonna vuota — l'etichetta
          // "Aggiuntivo" basta a distinguerlo dai ruoli base.
          if (slot.buco)
            Expanded(
              flex: 2,
              // Buco di un ruolo escluso dai filtri: trattino neutro invece
              // del rosso, coerente col fatto che non conta come buco.
              child: Text(
                escluso ? '—' : 'MANCANTE',
                style: TextStyle(
                  color: escluso ? coloreTesto(context, 0.3) : kPrimary,
                  fontSize: 13,
                  fontWeight: escluso ? FontWeight.normal : FontWeight.bold,
                ),
              ),
            )
          else ...[
            // Le due colonne del foglio affiancate: titolare e sostituti.
            // L'icona persona segue la regola del calendario: il titolare
            // sostituito quel giorno non lavora, quindi niente icona.
            Expanded(
              child: _nomeConSegnalino(
                slot.titolare.isEmpty ? '—' : slot.titolare,
                TextStyle(
                  color: slot.titolare.isEmpty ? coloreTesto(context, 0.3) : coloreTesto(context),
                  fontSize: 13,
                ),
                _matchNomeCercato(slot.titolare) && slot.sostituti.isEmpty,
              ),
            ),
            Expanded(
              child: _nomeConSegnalino(
                slot.sostituti.isEmpty ? '—' : slot.sostituti,
                TextStyle(
                  color: slot.sostituti.isEmpty ? coloreTesto(context, 0.3) : coloreTesto(context, 0.7),
                  fontSize: 13,
                  fontStyle: slot.sostituti.isEmpty ? FontStyle.normal : FontStyle.italic,
                ),
                _matchNomeCercato(slot.sostituti),
              ),
            ),
          ],
          // Pulsante calendario per slot (centralino diurno): compatto per
          // non alzare la riga, l'orario dello slot è nel tooltip.
          if (calendarioInRiga && slot.orarioParsed != null)
            SizedBox(
              width: 26,
              height: 20,
              child: IconButton(
                icon: Icon(Icons.edit_calendar_outlined,
                    size: 16, color: coloreTesto(context, 0.7)),
                tooltip: 'Aggiungi al calendario (${slot.orario})',
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(),
                onPressed: () => _aggiungiAlCalendario([slot]),
              ),
            ),
        ],
      ),
    );
  }
}

/// Ricerca di un volontario nei turni del mese (equivalente della "Ricerca
/// Volontario" del tool HTML): cerca in titolari e sostituti, risultati in
/// ordine cronologico. Il tap su un risultato torna al calendario facendolo
/// saltare a quel giorno (pop col giorno come risultato della route).
class _RicercaVolontarioScreen extends StatefulWidget {
  final PianoMensile piano;
  const _RicercaVolontarioScreen({required this.piano});

  @override
  State<_RicercaVolontarioScreen> createState() => _RicercaVolontarioScreenState();
}

class _RicercaVolontarioScreenState extends State<_RicercaVolontarioScreen> {
  final _ctrl = TextEditingController();
  String _query = '';

  @override
  void initState() {
    super.initState();
    // Ripropone l'ultima ricerca (tipicamente si cerca sempre il proprio
    // nome), preselezionata: digitare un nome nuovo la sostituisce senza
    // doverla cancellare. Il check su text.isEmpty evita di sovrascrivere
    // quello che l'utente ha già digitato mentre le prefs caricavano.
    SharedPreferences.getInstance().then((prefs) {
      final ultima = prefs.getString(kPrefPianoTurniUltimaRicerca);
      if (ultima != null && ultima.isNotEmpty && mounted && _ctrl.text.isEmpty) {
        _ctrl.text = ultima;
        _ctrl.selection =
            TextSelection(baseOffset: 0, extentOffset: ultima.length);
        setState(() => _query = ultima);
      }
    });
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  /// Persiste la ricerca a ogni modifica, NON in dispose: il chiamante la
  /// rilegge subito dopo il pop per i segnalini sul calendario, e il dispose
  /// della route arriva solo a transizione finita — troppo tardi. Svuotare
  /// il campo di proposito dimentica anche la memoria.
  void _salvaUltimaRicerca(String testo) {
    final q = testo.trim();
    SharedPreferences.getInstance().then((prefs) =>
        q.isEmpty ? prefs.remove(kPrefPianoTurniUltimaRicerca) : prefs.setString(kPrefPianoTurniUltimaRicerca, q));
  }

  @override
  Widget build(BuildContext context) {
    final risultati = widget.piano.cercaNome(_query);

    return Scaffold(
      appBar: AppBar(
        title: TextField(
          controller: _ctrl,
          autofocus: true,
          style: TextStyle(color: coloreTesto(context)),
          decoration: InputDecoration(
            hintText: 'Cerca nome o cognome...',
            hintStyle: TextStyle(color: coloreTesto(context, 0.38)),
            border: InputBorder.none,
          ),
          // Niente debounce: la ricerca è su una lista già in memoria.
          onChanged: (v) {
            setState(() => _query = v);
            _salvaUltimaRicerca(v);
          },
        ),
      ),
      body: _query.trim().isEmpty
          ? Center(
              child: Text(
                'Scrivi parte del nome per cercarlo nei turni del mese',
                style: TextStyle(color: coloreTesto(context, 0.38), fontSize: 13),
              ),
            )
          : risultati.isEmpty
              ? Center(
                  child: Text(
                    'Nessun turno trovato per "${_query.trim()}"',
                    style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 13),
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                  itemCount: risultati.length + 1,
                  itemBuilder: (ctx, i) {
                    if (i == 0) {
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(
                          risultati.length == 1
                              ? '1 turno trovato'
                              : '${risultati.length} turni trovati',
                          style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 12),
                        ),
                      );
                    }
                    return _rigaRisultato(risultati[i - 1]);
                  },
                ),
    );
  }

  Widget _rigaRisultato(SlotPiano slot) {
    final piano = widget.piano;
    final settimana =
        kGiorniSettimanaIt[DateTime(piano.anno, piano.mese, slot.giorno).weekday - 1];
    final colore = _colorePerSlot(slot);
    // Nel titolo del centralino la fascia c'è già; per gli altri il ruolo.
    final ruolo =
        slot.ruolo == RuoloPiano.centralino ? '' : ' · ${slot.ruolo.etichetta}';

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        dense: true,
        leading: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: colore.withValues(alpha: 0.15),
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: colore.withValues(alpha: 0.4)),
          ),
          alignment: Alignment.center,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(settimana,
                  style: TextStyle(color: colore, fontSize: 9, fontWeight: FontWeight.w600)),
              Text('${slot.giorno}',
                  style: TextStyle(color: colore, fontSize: 13, fontWeight: FontWeight.bold)),
            ],
          ),
        ),
        title: Text('${_titoloSlot(slot)}$ruolo',
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
        subtitle: Text(
          [
            if (slot.titolare.isNotEmpty) 'Di turno: ${slot.titolare}',
            if (slot.sostituti.isNotEmpty) 'Sost.: ${slot.sostituti}',
            if (slot.note.isNotEmpty) 'Nota: ${slot.note}',
          ].join(' · '),
          style: TextStyle(color: coloreTesto(context, 0.7), fontSize: 12),
        ),
        onTap: () => Navigator.pop(context, slot.giorno),
      ),
    );
  }
}
