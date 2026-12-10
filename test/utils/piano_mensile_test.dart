// Test del parser del piano turni mensile (lib/utils/piano_mensile.dart).
// I file XLSX di prova vengono costruiti in memoria col package excel stesso:
// niente fixture binarie nel repo, e ogni test dichiara esattamente la
// struttura del foglio che sta verificando.
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:excel/excel.dart';
import 'package:ambu_turni/utils/piano_mensile.dart';

/// Scrive un testo nella cella (es. 'A6') della scheda [foglio], creandola.
void scrivi(Excel excel, String foglio, String cella, String testo) {
  excel[foglio].cell(CellIndex.indexByString(cella)).value = TextCellValue(testo);
}

/// Codifica il workbook e lo riparsa col parser sotto test.
PianoMensile parsa(Excel excel) => parsePianoMensile(excel.encode()!);

/// Workbook con una scheda giorno e la data del mese in B2.
Excel base(String nomeFoglio, {String dataB2 = '01/07/2026'}) {
  final excel = Excel.createExcel(); // contiene la scheda di default "Sheet1"
  scrivi(excel, nomeFoglio, 'B2', dataB2);
  return excel;
}

void main() {
  group('Data e struttura del file', () {
    test('mese e anno letti da B2 in formato testo gg/mm/aaaa', () {
      final piano = parsa(base('LUN 1'));
      expect(piano.anno, 2026);
      expect(piano.mese, 7);
      expect(piano.giorniNelMese, 31);
    });

    test('mese e anno letti da B2 come cella data', () {
      final excel = Excel.createExcel();
      excel['MAR 2'].cell(CellIndex.indexByString('B2')).value =
          const DateCellValue(year: 2026, month: 2, day: 1);
      final piano = parsa(excel);
      expect(piano.anno, 2026);
      expect(piano.mese, 2);
      expect(piano.giorniNelMese, 28);
    });

    test('file senza schede giorno rifiutato con FormatException', () {
      final excel = Excel.createExcel(); // solo "Sheet1"
      expect(() => parsePianoMensile(excel.encode()!), throwsFormatException);
    });

    test('numero del giorno dal nome scheda, anche con DIURNO', () {
      final excel = base('GIO DIURNO 5');
      scrivi(excel, 'GIO DIURNO 5', 'A6', 'H24');
      scrivi(excel, 'GIO DIURNO 5', 'C6', 'Rossi');
      final piano = parsa(excel);
      expect(piano.delGiorno(5), isNotEmpty);
    });
  });

  group('Blocchi equipaggio (H12/H24)', () {
    test('4 ruoli: titolare (C) e sostituti (D) separati, righe vuote come buchi', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A7', 'MATTINA');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'D6', 'Verdi');
      scrivi(excel, 'LUN 1', 'C7', 'Bianchi');
      // Terzo e Quarto (righe 8-9) lasciati vuoti -> buchi.

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(4));

      final autista = slots.firstWhere((s) => s.ruolo == RuoloPiano.autista);
      expect(autista.titolare, 'Rossi');
      expect(autista.sostituti, 'Verdi');
      expect(autista.buco, isFalse);
      expect(autista.descrizione, 'MATTINA');
      expect(autista.macro, 'H24');

      final cs = slots.firstWhere((s) => s.ruolo == RuoloPiano.cs);
      expect(cs.titolare, 'Bianchi');
      expect(cs.sostituti, isEmpty);

      expect(slots.firstWhere((s) => s.ruolo == RuoloPiano.terzo).buco, isTrue);
      expect(slots.firstWhere((s) => s.ruolo == RuoloPiano.quarto).buco, isTrue);
    });

    test('solo sostituto (D) senza titolare (C) non è un buco', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'D6', 'Verdi');

      final autista =
          parsa(excel).delGiorno(1).firstWhere((s) => s.ruolo == RuoloPiano.autista);
      expect(autista.buco, isFalse);
      expect(autista.titolare, isEmpty);
      expect(autista.sostituti, 'Verdi');
    });

    test('turno com\'è scritto nella seconda riga (solo colonna A)', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H12');
      scrivi(excel, 'LUN 1', 'A7', 'TURNO POMERIGGIO');
      scrivi(excel, 'LUN 1', 'B7', 'Cs'); // etichetta di riga, ignorata
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      final slots = parsa(excel).delGiorno(1);
      expect(slots.first.descrizione, 'TURNO POMERIGGIO');
      expect(slots.first.macro, 'H12');
    });

    test('senza turno nel foglio nessun default, nemmeno con DIURNO', () {
      // Prima valeva mattina sulla scheda DIURNO e sera altrimenti: una
      // fascia inventata, che il foglio non diceva.
      final diurno = base('LUN DIURNO 1');
      scrivi(diurno, 'LUN DIURNO 1', 'A6', 'H24');
      scrivi(diurno, 'LUN DIURNO 1', 'C6', 'Rossi');
      expect(parsa(diurno).delGiorno(1).first.descrizione, isEmpty);

      final notturno = base('LUN 1');
      scrivi(notturno, 'LUN 1', 'A6', 'H24');
      scrivi(notturno, 'LUN 1', 'C6', 'Rossi');
      expect(parsa(notturno).delGiorno(1).first.descrizione, isEmpty);
    });

    test('H24 "CVB" del foglio di dicembre: descrizione e orario del foglio, non sera', () {
      // Caso vero (MER 9, dicembre 2026): un terzo H24 sotto SERA e NOTTE,
      // con "CVB " in colonna A al posto della fascia. Prima compariva come
      // "H24 · Sera".
      final excel = base('MER 9', dataB2: '01/12/2026');
      for (final (cella, valore) in [
        ('A16', 'H24'), ('B16', 'AUT'), ('C16', 'TOBLINI SEL'), ('I16', 'AUTO 72'),
        ('A17', 'CVB '), ('B17', 'CAP'), ('C17', 'BRUNDU VAL'),
        ('A18', '20:00 - 06:00'), ('B18', 'SOC'), ('C18', 'TANDI SIM'),
        ('A19', '10'), ('B19', 'ALL'),
      ]) {
        scrivi(excel, 'MER 9', cella, valore);
      }
      final piano = parsa(excel);
      final slots = piano.delGiorno(9);
      expect(slots, hasLength(4));
      expect(slots.every((s) => s.descrizione == 'CVB'), isTrue);
      // Nessuna fascia preimpostata, nemmeno nella cache.
      expect(slots.first.toMap().containsKey('fascia'), isFalse);
      expect(slots.first.orario, '20:00 - 06:00');
      final (inizio, fine) = piano.intervalloEvento(slots.first)!;
      expect(inizio, DateTime(2026, 12, 9, 20, 0));
      expect(fine, DateTime(2026, 12, 10, 6, 0));
    });

    test('schede diurna e notturna dello stesso giorno: blocchi distinti', () {
      // Regressione: il contatore dei blocchi era per scheda, quindi il primo
      // blocco della scheda diurna e il primo della notturna (stesso giorno)
      // collidevano, mescolando i due equipaggi nel raggruppamento per blocco.
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'H24');
      scrivi(excel, 'LUN DIURNO 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Neri');

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(8));
      expect(slots.map((s) => s.blocco).toSet(), hasLength(2));
      // Ogni blocco ha il suo equipaggio: se i blocchi collidessero, Rossi
      // (diurna) e Neri (notturna) finirebbero nello stesso.
      final autisti = {
        for (final s in slots.where((s) => s.ruolo == RuoloPiano.autista))
          s.blocco: s.titolare,
      };
      expect(autisti.values.toSet(), {'Rossi', 'Neri'});
    });

    test('due blocchi nello stesso giorno restano equipaggi distinti', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A7', 'MATTINA');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'A10', 'H24');
      scrivi(excel, 'LUN 1', 'A11', 'NOTTE');
      scrivi(excel, 'LUN 1', 'C10', 'Neri');

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(8));
      expect(slots.map((s) => s.blocco).toSet(), {1, 2});
      final notte = slots.where((s) => s.descrizione == 'NOTTE');
      expect(notte, hasLength(4));
    });
  });

  group('Persone aggiuntive (righe SOC/ALL)', () {
    /// Blocco con le etichette di colonna B come nel foglio reale.
    void blocco(Excel excel, int r0, String macro, {int aggiuntive = 0}) {
      scrivi(excel, 'LUN 1', 'A$r0', macro);
      const etichette = ['AUT', 'CAP', 'SOC', 'ALL'];
      for (var i = 0; i < etichette.length; i++) {
        scrivi(excel, 'LUN 1', 'B${r0 + i}', etichette[i]);
      }
      for (var i = 0; i < aggiuntive; i++) {
        scrivi(excel, 'LUN 1', 'B${r0 + 4 + i}', 'SOC/ALL');
      }
    }

    test('righe SOC/ALL compilate diventano slot aggiuntivi, mai buchi', () {
      final excel = base('LUN 1');
      blocco(excel, 6, 'ASSISTENZA', aggiuntive: 3);
      scrivi(excel, 'LUN 1', 'A7', 'Concerto');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'C10', 'Extra1');
      // Riga 11 SOC/ALL vuota: posto libero, non un buco.
      scrivi(excel, 'LUN 1', 'D12', 'Extra2');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      final aggiuntivi =
          slots.where((s) => s.ruolo == RuoloPiano.aggiuntivo).toList();
      expect(aggiuntivi.map((s) => s.titolare + s.sostituti), ['Extra1', '', 'Extra2']);
      expect(aggiuntivi.map((s) => s.postoLibero), [false, true, false]);
      expect(aggiuntivi.every((s) => !s.buco), isTrue);
      // Stesso blocco dei 4 ruoli base, buchi contati solo su quelli.
      expect(slots.map((s) => s.blocco).toSet(), hasLength(1));
      expect(piano.buchiDelGiorno(1), hasLength(3));
      expect(piano.giorniInServizio('extra2'), {1});
    });

    test('esempio reale: AUT, CAP, poi SOC/ALL anche su Terzo e Quarto', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'ASSISTENZA');
      scrivi(excel, 'LUN 1', 'A7', 'Fiera');
      const etichette = ['AUT', 'CAP', 'SOC/ALL', 'SOC/ALL', 'SOC/ALL', 'SOC/ALL'];
      for (var i = 0; i < etichette.length; i++) {
        scrivi(excel, 'LUN 1', 'B${6 + i}', etichette[i]);
      }
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'C10', 'Verdi');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      // Le prime 4 righe restano i ruoli base (per posizione), le altre 2
      // sono aggiuntive: una occupata, una posto libero.
      expect(slots.map((s) => s.ruolo), [
        RuoloPiano.autista, RuoloPiano.cs, RuoloPiano.terzo, RuoloPiano.quarto,
        RuoloPiano.aggiuntivo, RuoloPiano.aggiuntivo,
      ]);
      expect(slots[4].titolare, 'Verdi');
      expect(slots[5].postoLibero, isTrue);
      // Buchi: Cs, Terzo, Quarto — non il posto libero.
      expect(piano.buchiDelGiorno(1), hasLength(3));
    });

    test('esempio reale: 5ª riga SOC/ALL vuota, 6ª ALL compilata', () {
      // Caso del foglio di dicembre 2026: le righe in più possono avere
      // etichetta "ALL" e mescolarsi con "SOC/ALL" nello stesso blocco.
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'ASSISTENZA');
      scrivi(excel, 'LUN 1', 'A7', 'Mercatino');
      const etichette = ['AUT', 'CAP', 'SOC/ALL', 'SOC/ALL', 'SOC/ALL', 'ALL'];
      for (var i = 0; i < etichette.length; i++) {
        scrivi(excel, 'LUN 1', 'B${6 + i}', etichette[i]);
      }
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'C11', 'Pino');

      final piano = parsa(excel);
      final aggiuntivi = piano
          .delGiorno(1)
          .where((s) => s.ruolo == RuoloPiano.aggiuntivo)
          .toList();
      expect(aggiuntivi.map((s) => s.titolare), ['', 'Pino']);
      expect(aggiuntivi.map((s) => s.postoLibero), [true, false]);
      expect(piano.giorniInServizio('pino'), {1});
    });

    test('righe aggiuntive con sola etichetta ALL', () {
      final excel = base('LUN 1');
      blocco(excel, 6, 'ASSISTENZA');
      scrivi(excel, 'LUN 1', 'A7', 'Concerto');
      scrivi(excel, 'LUN 1', 'B10', 'ALL');
      scrivi(excel, 'LUN 1', 'B11', 'ALL');
      scrivi(excel, 'LUN 1', 'C11', 'Extra');

      final aggiuntivi = parsa(excel)
          .delGiorno(1)
          .where((s) => s.ruolo == RuoloPiano.aggiuntivo)
          .toList();
      expect(aggiuntivi.map((s) => s.titolare), ['', 'Extra']);
    });

    test('il blocco successivo dopo le righe SOC/ALL viene letto normalmente', () {
      final excel = base('LUN 1');
      blocco(excel, 6, 'H24', aggiuntive: 1); // righe 6-10
      blocco(excel, 11, 'H12'); // attaccato, senza riga vuota
      scrivi(excel, 'LUN 1', 'C10', 'Extra');
      scrivi(excel, 'LUN 1', 'C11', 'Bianchi');

      final slots = parsa(excel).delGiorno(1);
      final h12 = slots.where((s) => s.macro == 'H12').toList();
      expect(h12, hasLength(4));
      expect(h12.first.ruolo, RuoloPiano.autista);
      expect(h12.first.titolare, 'Bianchi');
      expect(slots.where((s) => s.ruolo == RuoloPiano.aggiuntivo), hasLength(1));
    });

    test('blocco senza righe SOC/ALL: non assorbe il blocco AUT/CAP che segue', () {
      final excel = base('LUN 1');
      blocco(excel, 6, 'H24');
      blocco(excel, 10, 'H12');
      scrivi(excel, 'LUN 1', 'C10', 'Bianchi');

      final slots = parsa(excel).delGiorno(1);
      expect(slots.where((s) => s.ruolo == RuoloPiano.aggiuntivo), isEmpty);
      expect(slots.firstWhere((s) => s.macro == 'H12').titolare, 'Bianchi');
    });

    test('assistenza template con righe SOC/ALL vuote resta ignorata', () {
      final excel = base('LUN 1');
      blocco(excel, 6, 'ASSISTENZA', aggiuntive: 2);
      expect(parsa(excel).delGiorno(1), isEmpty);
    });
  });

  group('Centralino', () {
    test('MATTINA e POMERIGGIO in colonna B: due slot su due righe', () {
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN DIURNO 1', 'B6', 'MATTINA');
      scrivi(excel, 'LUN DIURNO 1', 'B7', 'POMERIGGIO');
      scrivi(excel, 'LUN DIURNO 1', 'C6', 'Neri');
      // Riga 7 (pomeriggio) vuota -> buco.

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(2));
      expect(slots.every((s) => s.ruolo == RuoloPiano.centralino), isTrue);
      expect(slots.every((s) => s.macro == 'H24'), isTrue);

      final mattina = slots.firstWhere((s) => s.descrizione == 'MATTINA');
      expect(mattina.titolare, 'Neri');
      final pomeriggio = slots.firstWhere((s) => s.descrizione == 'POMERIGGIO');
      expect(pomeriggio.buco, isTrue);
    });

    test('SERA e poi ALL in colonna B: un solo slot di sera', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN 1', 'B6', 'SERA');
      scrivi(excel, 'LUN 1', 'B7', 'ALL');
      scrivi(excel, 'LUN 1', 'B8', 'ALL');
      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(1));
      expect(slots.single.descrizione, 'SERA');
      expect(slots.single.buco, isTrue);
    });

    test('il turno viene dalla colonna B, non da DIURNO nel nome', () {
      // Un turno che la scheda non farebbe pensare: NOTTE su una diurna.
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN DIURNO 1', 'B6', 'NOTTE');
      final slots = parsa(excel).delGiorno(1);
      expect(slots.map((s) => s.descrizione), ['NOTTE']);
    });

    test('niente in colonna B: un solo slot, senza descrizione', () {
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN DIURNO 1', 'C6', 'Neri');
      scrivi(excel, 'LUN DIURNO 1', 'C7', 'Bianchi'); // riga senza turno: non è uno slot
      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(1));
      expect(slots.single.descrizione, isEmpty);
      expect(slots.single.titolare, 'Neri');
    });

    test('colonna B della riga orario ignorata anche per il centralino', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN 1', 'A7', '20:00 - 8:00');
      scrivi(excel, 'LUN 1', 'B7', 'ALL'); // etichetta di ruolo, non l'orario
      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(1));
      expect(slots.single.orario, '20:00 - 8:00');
    });
  });

  group('Blocchi senza titolo', () {
    test('con i nomi si leggono, senza buchi; il nome conta come in servizio', () {
      // Caso vero (GIO 10, dicembre 2026): nomi nel terzo blocco con la
      // colonna A vuota. Prima sparivano.
      final excel = base('GIO 10', dataB2: '01/12/2026');
      for (final (cella, valore) in [
        ('B16', 'AUT'), ('C16', 'ARRIGONI FAB'),
        ('B17', 'CAP'),
        ('B18', 'SOC'), ('C18', 'TOSI MAS'),
        ('A19', '0'), ('B19', 'ALL'),
      ]) {
        scrivi(excel, 'GIO 10', cella, valore);
      }
      final piano = parsa(excel);
      final slots = piano.delGiorno(10);
      expect(slots, hasLength(4));
      expect(slots.every((s) => s.senzaTitolo && s.macro.isEmpty), isTrue);
      expect(slots.map((s) => s.titolare), ['ARRIGONI FAB', '', 'TOSI MAS', '']);
      // Il segnale è "da sistemare" per il blocco, non i buchi dei ruoli.
      expect(piano.buchiDelGiorno(10), isEmpty);
      expect(piano.giorniInServizio('arrigoni'), {10});
    });

    test('senza nomi è spazio predisposto; serve AUT in colonna B', () {
      final vuoto = base('LUN 1');
      scrivi(vuoto, 'LUN 1', 'B16', 'AUT');
      scrivi(vuoto, 'LUN 1', 'B17', 'CAP');
      scrivi(vuoto, 'LUN 1', 'I16', 'nota');
      expect(parsa(vuoto).delGiorno(1), isEmpty);

      final senzaAut = base('LUN 1');
      scrivi(senzaAut, 'LUN 1', 'C16', 'Rossi');
      expect(parsa(senzaAut).delGiorno(1), isEmpty);
    });
  });

  group('Assistenze e gettoni', () {
    test('blocco template (senza descrizione né nomi) ignorato', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'ASSISTENZA');
      expect(parsa(excel).delGiorno(1), isEmpty);
    });

    test('blocco compilato genera slot con flag assistenza', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'GETTONE');
      scrivi(excel, 'LUN 1', 'A7', 'MATTINA');
      scrivi(excel, 'LUN 1', 'C8', 'Gialli'); // Terzo assegnato

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(4));
      expect(slots.every((s) => s.assistenza), isTrue);
      final terzo = slots.firstWhere((s) => s.ruolo == RuoloPiano.terzo);
      expect(terzo.titolare, 'Gialli');
      expect(slots.where((s) => s.buco), hasLength(3));
    });

    test('nome dell\'assistenza dalla seconda riga, testo originale', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'ASSISTENZA');
      scrivi(excel, 'LUN 1', 'A7', 'Partita Calcio pomeriggio');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');

      final slots = parsa(excel).delGiorno(1);
      expect(slots.map((s) => s.descrizione).toSet(), {'Partita Calcio pomeriggio'});
      // E sopravvive al roundtrip della cache.
      expect(SlotPiano.fromMap(slots.first.toMap()).descrizione,
          'Partita Calcio pomeriggio');
    });

    test('blocco con soli nomi (senza descrizione fascia) non è un template', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'ASSISTENZA');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(4));
    });
  });

  group('USCITA MEZZI e righe estranee', () {
    test('salta 6 righe e riprende dal blocco successivo', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'USCITA MEZZI');
      // Righe 7-11: contenuto del blocco uscita mezzi, da ignorare anche se
      // una cella contiene per caso una parola chiave in colonna C.
      scrivi(excel, 'LUN 1', 'C7', 'Rossi');
      scrivi(excel, 'LUN 1', 'A12', 'H12');
      scrivi(excel, 'LUN 1', 'A13', 'SERA');
      scrivi(excel, 'LUN 1', 'C12', 'Blu');

      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(4));
      expect(slots.first.macro, 'H12');
      expect(slots.first.descrizione, 'SERA');
      expect(slots.first.titolare, 'Blu');
    });

    test('righe non riconosciute prima e in mezzo vengono ignorate', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'NOTE VARIE');
      scrivi(excel, 'LUN 1', 'A8', 'H24');
      scrivi(excel, 'LUN 1', 'C8', 'Rossi');
      final slots = parsa(excel).delGiorno(1);
      expect(slots, hasLength(4));
      expect(slots.first.titolare, 'Rossi');
    });
  });

  group('cercaNome', () {
    Excel fixture() {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi Mario');
      scrivi(excel, 'LUN 1', 'D7', 'De Rossi');
      scrivi(excel, 'MAR 2', 'A6', 'H12');
      scrivi(excel, 'MAR 2', 'C7', 'Bianchi');
      return excel;
    }

    test('trova per sottostringa case-insensitive in titolari e sostituti', () {
      final piano = parsa(fixture());
      // "rossi" compare come titolare (giorno 1) e come sostituto (giorno 1).
      final rossi = piano.cercaNome('rossi');
      expect(rossi, hasLength(2));
      expect(rossi.every((s) => s.giorno == 1), isTrue);

      final bianchi = piano.cercaNome('BIANCHI');
      expect(bianchi, hasLength(1));
      expect(bianchi.single.giorno, 2);
      expect(bianchi.single.ruolo, RuoloPiano.cs);
    });

    test('risultati in ordine cronologico e query vuota senza risultati', () {
      final excel = fixture();
      scrivi(excel, 'MER 3', 'A6', 'H24');
      scrivi(excel, 'MER 3', 'C6', 'Rossi');
      final piano = parsa(excel);

      final giorni = piano.cercaNome('rossi').map((s) => s.giorno).toList();
      expect(giorni, [1, 1, 3]);

      expect(piano.cercaNome(''), isEmpty);
      expect(piano.cercaNome('   '), isEmpty);
    });
  });

  group('Orario del blocco e intervalloEvento', () {
    test('orario letto dalla terza riga del blocco (colonna info)', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A7', 'SERA');
      scrivi(excel, 'LUN 1', 'A8', '18:30 - 23:30');
      scrivi(excel, 'LUN 1', 'A9', '5,0'); // monte ore: ignorato
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      // Tutti gli slot del blocco condividono lo stesso orario.
      expect(slots.map((s) => s.orario).toSet(), {'18:30 - 23:30'});

      final orario = slots.first.orarioParsed;
      expect(orario, isNotNull);
      expect((orario!.oraInizio, orario.minInizio), (18, 30));
      expect((orario.oraFine, orario.minFine), (23, 30));

      final (inizio, fine) = piano.intervalloEvento(slots.first)!;
      expect(inizio, DateTime(2026, 7, 1, 18, 30));
      expect(fine, DateTime(2026, 7, 1, 23, 30));
    });

    test('colonna B della riga orario ignorata (contiene il ruolo, non l\'orario)', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A8', '18:30 - 23:30');
      scrivi(excel, 'LUN 1', 'B8', 'Terzo'); // etichetta di riga, non l'orario
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');

      final slots = parsa(excel).delGiorno(1);
      expect(slots.map((s) => s.orario).toSet(), {'18:30 - 23:30'});
    });

    test('orario con punto come separatore e trattino lungo', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H12');
      scrivi(excel, 'LUN 1', 'A8', '7.30 – 13.30');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');

      final orario = parsa(excel).delGiorno(1).first.orarioParsed;
      expect(orario, isNotNull);
      expect((orario!.oraInizio, orario.minInizio), (7, 30));
      expect((orario.oraFine, orario.minFine), (13, 30));
    });

    test('turno a cavallo di mezzanotte: fine il giorno dopo, anche a fine mese', () {
      final excel = base('VEN 31');
      scrivi(excel, 'VEN 31', 'A6', 'H24');
      scrivi(excel, 'VEN 31', 'A7', 'NOTTE');
      scrivi(excel, 'VEN 31', 'A8', '23:30 - 7:00');
      scrivi(excel, 'VEN 31', 'C6', 'Rossi');

      final piano = parsa(excel);
      final (inizio, fine) = piano.intervalloEvento(piano.delGiorno(31).first)!;
      expect(inizio, DateTime(2026, 7, 31, 23, 30));
      expect(fine, DateTime(2026, 8, 1, 7, 0)); // rollover di mese
    });

    test('centralino diurno: i due intervalli separati da "/" divisi tra gli slot', () {
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN DIURNO 1', 'B6', 'MATTINA');
      scrivi(excel, 'LUN DIURNO 1', 'B7', 'POMERIGGIO');
      scrivi(excel, 'LUN DIURNO 1', 'A7', '8:30 - 13:30/13:30 - 18:30');
      scrivi(excel, 'LUN DIURNO 1', 'A8', '5,0'); // monte ore: ignorato
      scrivi(excel, 'LUN DIURNO 1', 'C6', 'Neri');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      final mattina = slots.firstWhere((s) => s.descrizione == 'MATTINA');
      final pomeriggio = slots.firstWhere((s) => s.descrizione == 'POMERIGGIO');
      expect(mattina.orario, '8:30 - 13:30');
      expect(pomeriggio.orario, '13:30 - 18:30');

      final (inizioM, fineM) = piano.intervalloEvento(mattina)!;
      expect(inizioM, DateTime(2026, 7, 1, 8, 30));
      expect(fineM, DateTime(2026, 7, 1, 13, 30));
      final (inizioP, fineP) = piano.intervalloEvento(pomeriggio)!;
      expect(inizioP, DateTime(2026, 7, 1, 13, 30));
      expect(fineP, DateTime(2026, 7, 1, 18, 30));
    });

    test('centralino serale: orario singolo sulla riga sotto il titolo', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN 1', 'A7', '18:30 - 23:30');
      scrivi(excel, 'LUN 1', 'C6', 'Neri');

      final piano = parsa(excel);
      final slot = piano.delGiorno(1).single;
      expect(slot.orario, '18:30 - 23:30');
      final (inizio, fine) = piano.intervalloEvento(slot)!;
      expect(inizio, DateTime(2026, 7, 1, 18, 30));
      expect(fine, DateTime(2026, 7, 1, 23, 30));
    });

    test('senza orario (o testo non riconoscibile) niente intervallo', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A8', 'orario da definire');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      // Centralino: blocco senza riga orario.
      scrivi(excel, 'LUN 1', 'A10', 'CENTRALINO');
      scrivi(excel, 'LUN 1', 'C10', 'Neri');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      final h24 = slots.firstWhere((s) => s.macro == 'H24' && s.ruolo != RuoloPiano.centralino);
      expect(h24.orarioParsed, isNull);
      expect(piano.intervalloEvento(h24), isNull);

      final centralino = slots.firstWhere((s) => s.ruolo == RuoloPiano.centralino);
      expect(centralino.orario, isEmpty);
      expect(piano.intervalloEvento(centralino), isNull);
    });

    test('orario con valori fuori scala non riconosciuto', () {
      const slot = SlotPiano(
          giorno: 1, blocco: 1, macro: 'H24', ruolo: RuoloPiano.autista,
          titolare: 'Rossi', sostituti: '',
          orario: '25:00 - 99:99');
      expect(slot.orarioParsed, isNull);
    });
  });

  group('giorniInServizio', () {
    test('titolare senza sostituto sì, titolare sostituito no, sostituto sì', () {
      final excel = base('LUN 1');
      // Giorno 1: Rossi titolare senza sostituto -> in servizio.
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      // Giorno 2: Rossi titolare ma sostituito da Verdi -> NON in servizio;
      // Verdi (sostituto) sì.
      scrivi(excel, 'MAR 2', 'A6', 'H24');
      scrivi(excel, 'MAR 2', 'C6', 'Rossi');
      scrivi(excel, 'MAR 2', 'D6', 'Verdi');

      final piano = parsa(excel);
      expect(piano.giorniInServizio('rossi'), {1});
      expect(piano.giorniInServizio('verdi'), {2});
      // cercaNome invece elenca ogni comparsa: Rossi appare entrambi i giorni.
      expect(piano.cercaNome('rossi').map((s) => s.giorno).toSet(), {1, 2});
    });

    test('sostituito in uno slot ma sostituto in un altro dello stesso giorno', () {
      final excel = base('LUN 1');
      // Rossi cede il posto di autista a Verdi ma copre il Cs per Bianchi:
      // il giorno resta segnato (lavora comunque).
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'D6', 'Verdi');
      scrivi(excel, 'LUN 1', 'C7', 'Bianchi');
      scrivi(excel, 'LUN 1', 'D7', 'Rossi');

      final piano = parsa(excel);
      expect(piano.giorniInServizio('rossi'), {1});
      expect(piano.giorniInServizio('bianchi'), isEmpty);
    });

    test('slotInServizio: stessa regola, slot in ordine cronologico', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi'); // titolare non sostituito: sì
      scrivi(excel, 'LUN 1', 'C7', 'Rossi');
      scrivi(excel, 'LUN 1', 'D7', 'Verdi'); // Rossi sostituito: no
      scrivi(excel, 'MAR 2', 'A6', 'H12');
      scrivi(excel, 'MAR 2', 'D8', 'Rossi'); // sostituto: sì

      final slots = parsa(excel).slotInServizio('rossi');
      expect(slots.map((s) => (s.giorno, s.ruolo)), [
        (1, RuoloPiano.autista),
        (2, RuoloPiano.terzo),
      ]);
      expect(parsa(excel).slotInServizio(' '), isEmpty);
    });

    test('query vuota: nessun giorno', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      final piano = parsa(excel);
      expect(piano.giorniInServizio(''), isEmpty);
      expect(piano.giorniInServizio('   '), isEmpty);
    });
  });

  group('Note (colonna I)', () {
    test('nota letta su ognuna delle 4 righe del blocco, legata al suo ruolo', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A7', 'SERA');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'I6', 'Arriva alle 20');
      scrivi(excel, 'LUN 1', 'I7', 'Nota Cs');
      scrivi(excel, 'LUN 1', 'I8', 'Nota Terzo');
      scrivi(excel, 'LUN 1', 'I9', 'Nota Quarto');

      final slots = parsa(excel).delGiorno(1);
      String nota(RuoloPiano r) => slots.firstWhere((s) => s.ruolo == r).note;
      expect(nota(RuoloPiano.autista), 'Arriva alle 20');
      expect(nota(RuoloPiano.cs), 'Nota Cs');
      expect(nota(RuoloPiano.terzo), 'Nota Terzo');
      expect(nota(RuoloPiano.quarto), 'Nota Quarto');
    });

    test('nota assente = stringa vuota; una nota non copre un buco', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'I8', 'Cercasi terzo');

      final slots = parsa(excel).delGiorno(1);
      expect(slots.firstWhere((s) => s.ruolo == RuoloPiano.autista).note, isEmpty);
      final terzo = slots.firstWhere((s) => s.ruolo == RuoloPiano.terzo);
      expect(terzo.note, 'Cercasi terzo');
      expect(terzo.buco, isTrue);
    });

    test('centralino diurno: nota per ciascuno dei due slot', () {
      final excel = base('LUN DIURNO 1');
      scrivi(excel, 'LUN DIURNO 1', 'A6', 'CENTRALINO');
      scrivi(excel, 'LUN DIURNO 1', 'B6', 'MATTINA');
      scrivi(excel, 'LUN DIURNO 1', 'B7', 'POMERIGGIO');
      scrivi(excel, 'LUN DIURNO 1', 'I6', 'Nota mattina');
      scrivi(excel, 'LUN DIURNO 1', 'I7', 'Nota pomeriggio');

      final slots = parsa(excel).delGiorno(1);
      expect(slots.map((s) => s.note).toList(), ['Nota mattina', 'Nota pomeriggio']);
    });

    test('cache senza campo note (formato precedente) letta come nota vuota', () {
      final slot = SlotPiano.fromMap({
        'giorno': 1, 'blocco': 1, 'macro': 'H24',
        'ruolo': 'autista', 'fascia': 'sera',
        'titolare': 'Rossi', 'sostituti': '', 'orario': '',
      });
      expect(slot.note, isEmpty);
    });
  });

  group('Serializzazione cache (toMap/fromMap)', () {
    test('roundtrip JSON preserva slot, orari, blocchi e metodi derivati', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'A7', 'NOTTE');
      scrivi(excel, 'LUN 1', 'A8', '23:30 - 7:00');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi');
      scrivi(excel, 'LUN 1', 'D7', 'Verdi');
      scrivi(excel, 'LUN 1', 'I7', 'Nota del Cs');
      scrivi(excel, 'LUN 1', 'A10', 'CENTRALINO');
      scrivi(excel, 'LUN 1', 'A11', '18:30 - 23:30');
      scrivi(excel, 'LUN 1', 'C10', 'Neri');

      final piano = parsa(excel);
      // Passa da una stringa JSON vera, come farà il file di cache.
      final copia = PianoMensile.fromMap(
          jsonDecode(jsonEncode(piano.toMap())) as Map<String, dynamic>);

      expect(copia.anno, piano.anno);
      expect(copia.mese, piano.mese);
      final originali = piano.delGiorno(1);
      final ricostruiti = copia.delGiorno(1);
      expect(ricostruiti, hasLength(originali.length));
      for (var i = 0; i < originali.length; i++) {
        expect(ricostruiti[i].toMap(), originali[i].toMap());
      }
      // I metodi derivati devono funzionare identici sul piano ricostruito.
      expect(copia.buchiDelGiorno(1).length, piano.buchiDelGiorno(1).length);
      expect(copia.giorniInServizio('verdi'), piano.giorniInServizio('verdi'));
      expect(copia.intervalloEvento(ricostruiti.first),
          piano.intervalloEvento(originali.first));
    });

    test('fromMap con valori sconosciuti lancia (cache trattata come assente)', () {
      expect(
        () => SlotPiano.fromMap({
          'giorno': 1, 'blocco': 1, 'macro': 'H24',
          'ruolo': 'inventato', 'fascia': 'sera',
          'titolare': '', 'sostituti': '', 'orario': '',
        }),
        throwsArgumentError,
      );
    });
  });

  group('buchiDelGiorno con filtri ruolo', () {
    test('esclude i ruoli filtrati dal conteggio', () {
      final excel = base('LUN 1');
      scrivi(excel, 'LUN 1', 'A6', 'H24');
      scrivi(excel, 'LUN 1', 'C6', 'Rossi'); // solo autista coperto

      final piano = parsa(excel);
      expect(piano.buchiDelGiorno(1), hasLength(3)); // cs, terzo, quarto
      expect(
        piano.buchiDelGiorno(1, ruoliEsclusi: {RuoloPiano.quarto, RuoloPiano.terzo}),
        hasLength(1),
      );
    });
  });

  group('Foglio reale', () {
    // Riproduce cella per cella un vero foglio "SERA/NOTTE" (scheda
    // notturna, non DIURNO) fornito dall'utente, colonna B compresa (le
    // etichette di ruolo AUT/CAP/SOC/ALL, che il parser deve ignorare) —
    // non solo frammenti sintetici minimi come gli altri test. Regressione
    // concreta per la lettura "solo colonna A" di descrizione/orario.
    test('blocchi H24 sera/notte, template vuoti e centralino sera', () {
      final excel = Excel.createExcel();
      scrivi(excel, 'MER 1', 'B2', '1/7/2026');
      scrivi(excel, 'MER 1', 'D2', 'SERA/NOTTE');
      scrivi(excel, 'MER 1', 'A4', 'Turno del MERCOLEDI');
      scrivi(excel, 'MER 1', 'B4', 'QUAL.');
      scrivi(excel, 'MER 1', 'C4', 'NOMINATIVO');
      scrivi(excel, 'MER 1', 'D4', 'SOSTITUZIONE');

      // Blocco H24 di sera, righe 6-9.
      scrivi(excel, 'MER 1', 'A6', 'H24');
      scrivi(excel, 'MER 1', 'B6', 'AUT');
      scrivi(excel, 'MER 1', 'C6', 'GUARNIERI BAR');
      scrivi(excel, 'MER 1', 'A7', 'SERA');
      scrivi(excel, 'MER 1', 'B7', 'CAP');
      scrivi(excel, 'MER 1', 'C7', 'PIANTELLI CRI');
      scrivi(excel, 'MER 1', 'A8', '18:30 - 23:30');
      scrivi(excel, 'MER 1', 'B8', 'SOC');
      scrivi(excel, 'MER 1', 'C8', 'TANDI SIM');
      scrivi(excel, 'MER 1', 'A9', '5,0');
      scrivi(excel, 'MER 1', 'B9', 'ALL');
      scrivi(excel, 'MER 1', 'C9', 'GRANCHI PAO');

      // Blocco H24 di notte, righe 11-14: sostituzione sull'Autista,
      // orario a cavallo di mezzanotte.
      scrivi(excel, 'MER 1', 'A11', 'H24');
      scrivi(excel, 'MER 1', 'B11', 'AUT');
      scrivi(excel, 'MER 1', 'C11', 'VOLPE BAR');
      scrivi(excel, 'MER 1', 'D11', 'CHIERICI');
      scrivi(excel, 'MER 1', 'A12', 'NOTTE');
      scrivi(excel, 'MER 1', 'B12', 'CAP');
      scrivi(excel, 'MER 1', 'C12', 'PIANTELLI CRI');
      scrivi(excel, 'MER 1', 'A13', '23:30 - 6:00');
      scrivi(excel, 'MER 1', 'B13', 'SOC');
      scrivi(excel, 'MER 1', 'C13', 'MARRUNCHEDDU MAR');
      scrivi(excel, 'MER 1', 'A14', '6,5');
      scrivi(excel, 'MER 1', 'B14', 'ALL');
      scrivi(excel, 'MER 1', 'C14', 'GRANCHI PAO');

      // Tre blocchi H12 template mai compilati (righe 16-19, 21-24, 26-29):
      // nessun macro in colonna A, solo le etichette di ruolo in B —
      // devono restare del tutto ignorati, zero slot.
      for (final r0 in [16, 21, 26]) {
        const ruoli = ['AUT', 'CAP', 'SOC', 'ALL'];
        for (var i = 0; i < ruoli.length; i++) {
          scrivi(excel, 'MER 1', 'B${r0 + i}', ruoli[i]);
        }
        scrivi(excel, 'MER 1', 'A${r0 + 3}', '0,0');
      }

      // Centralino di sera, righe 31-33 (colonna B qui non è un ruolo ma
      // "SERA"/"ALL", ulteriore prova che il parser non deve mai leggerla).
      scrivi(excel, 'MER 1', 'A31', 'Centralino');
      scrivi(excel, 'MER 1', 'B31', 'SERA');
      scrivi(excel, 'MER 1', 'C31', 'LANDRIANI SER');
      scrivi(excel, 'MER 1', 'A32', '18:30 - 23:30');
      scrivi(excel, 'MER 1', 'B32', 'ALL');
      scrivi(excel, 'MER 1', 'A33', '5,0');
      scrivi(excel, 'MER 1', 'B33', 'ALL');

      final piano = parsa(excel);
      final slots = piano.delGiorno(1);
      // 4 (H24 sera) + 4 (H24 notte) + 1 (centralino sera).
      expect(slots, hasLength(9));

      final sera = slots.where((s) => s.blocco == 1).toList();
      expect(sera, hasLength(4));
      for (final s in sera) {
        expect(s.macro, 'H24');
        expect(s.descrizione, 'SERA');
        expect(s.orario, '18:30 - 23:30');
      }
      expect(sera.firstWhere((s) => s.ruolo == RuoloPiano.autista).titolare,
          'GUARNIERI BAR');
      expect(sera.firstWhere((s) => s.ruolo == RuoloPiano.quarto).titolare,
          'GRANCHI PAO');

      final notte = slots.where((s) => s.blocco == 2).toList();
      expect(notte, hasLength(4));
      for (final s in notte) {
        expect(s.macro, 'H24');
        expect(s.descrizione, 'NOTTE');
        expect(s.orario, '23:30 - 6:00');
      }
      final autistaNotte =
          notte.firstWhere((s) => s.ruolo == RuoloPiano.autista);
      expect(autistaNotte.titolare, 'VOLPE BAR');
      expect(autistaNotte.sostituti, 'CHIERICI');
      final (inizio, fine) = piano.intervalloEvento(autistaNotte)!;
      expect(inizio, DateTime(2026, 7, 1, 23, 30));
      expect(fine, DateTime(2026, 7, 2, 6, 0));

      final centralino = slots.where((s) => s.blocco == 3).toList();
      expect(centralino, hasLength(1));
      expect(centralino.single.ruolo, RuoloPiano.centralino);
      expect(centralino.single.descrizione, 'SERA');
      expect(centralino.single.orario, '18:30 - 23:30');
      expect(centralino.single.titolare, 'LANDRIANI SER');
    });
  });
}
