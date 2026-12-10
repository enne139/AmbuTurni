import 'package:intl/intl.dart';

// Nomi di mesi e giorni hardcoded in italiano: l'app non usa
// flutter_localizations (tutte le stringhe sono già italiane fisse) e
// DateFormat con locale 'it' richiederebbe initializeDateFormatting
// all'avvio — una dipendenza di setup in più per due liste di costanti.
// Condivisi da vista calendario turni e tool Piano turni.
const kMesiItaliani = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
];
const kGiorniSettimanaIt = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

// Formato date italiano visualizzato in lista e nei dettagli.
final _dateFormatter = DateFormat('dd/MM/yyyy');

/// Formatta una stringa data ISO (YYYY-MM-DD) in dd/MM/yyyy.
/// Restituisce '—' se la stringa è nulla o non parsabile.
String formatDate(String? isoDate) {
  if (isoDate == null || isoDate.isEmpty) return '—';
  try {
    final dt = DateTime.parse(isoDate);
    return _dateFormatter.format(dt);
  } catch (_) {
    return isoDate;
  }
}

/// Formatta le ore decimali in "Xh YYm" (es. 8.5 → "8h 30m").
/// Restituisce '—' se null.
String formatOre(double? ore) {
  if (ore == null) return '—';
  final h = ore.floor();
  final m = ((ore - h) * 60).round();
  if (m == 0) return '${h}h';
  return '${h}h ${m.toString().padLeft(2, '0')}m';
}

/// Converte "Xh YYm" o "X,Y" o "X.Y" in ore decimali.
/// Usato nel form per parsare il campo ore.
double? parseOre(String? input) {
  if (input == null || input.trim().isEmpty) return null;
  final s = input.trim().replaceAll(',', '.');
  // Formato "Xh Ym" o "Xh"
  final hm = RegExp(r'^(\d+)h\s*(\d+)?m?$').firstMatch(s);
  if (hm != null) {
    final h = int.parse(hm.group(1)!);
    final m = int.tryParse(hm.group(2) ?? '0') ?? 0;
    return h + m / 60;
  }
  return double.tryParse(s);
}

/// Durata in ore di un orario come "18:30 - 23:30" (anche "8.30-14:00",
/// "8 - 14" o col trattino lungo), null se il testo non contiene un
/// intervallo riconoscibile. Un turno che passa la mezzanotte ("23:30 -
/// 7:00") finisce il giorno dopo, e inizio uguale alla fine ("8:00 - 8:00")
/// vale 24 ore, come un H24. Serve all'icona "calcola" del campo Ore: le ore
/// restano un campo a parte e si calcolano solo quando l'utente lo chiede.
double? oreDaOrario(String? orario) {
  if (orario == null) return null;
  final m = RegExp(r'(\d{1,2})(?:[:.](\d{2}))?\s*[-–]\s*(\d{1,2})(?:[:.](\d{2}))?')
      .firstMatch(orario);
  if (m == null) return null;
  final oraInizio = int.parse(m.group(1)!);
  final minInizio = int.parse(m.group(2) ?? '0');
  final oraFine = int.parse(m.group(3)!);
  final minFine = int.parse(m.group(4) ?? '0');
  if (oraInizio > 24 || oraFine > 24 || minInizio > 59 || minFine > 59) {
    return null;
  }
  var minuti = (oraFine * 60 + minFine) - (oraInizio * 60 + minInizio);
  if (minuti <= 0) minuti += 24 * 60;
  return minuti / 60;
}

/// Converte una DateTime nella sola data ISO (YYYY-MM-DD), ignorando l'orario.
/// Formato identico alla colonna `data` di turni/assistenze: usato per
/// confrontare e raggruppare per giorno (es. vista calendario).
String dateToIso(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Restituisce la data ISO di oggi (YYYY-MM-DD).
String todayIso() => dateToIso(DateTime.now());
