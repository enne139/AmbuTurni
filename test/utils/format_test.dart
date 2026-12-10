// Test di oreDaOrario (lib/utils/format.dart): le ore calcolate dall'orario
// scritto nel form di turni e assistenze, con l'icona "calcola".
import 'package:flutter_test/flutter_test.dart';
import 'package:ambu_turni/utils/format.dart';

void main() {
  group('oreDaOrario', () {
    test('durata dall\'orario, anche coi formati del foglio', () {
      expect(oreDaOrario('18:30 - 23:30'), 5);
      expect(oreDaOrario('8.30-14:00'), 5.5);
      expect(oreDaOrario('8 - 14'), 6);
      expect(oreDaOrario('11:15 – 16:00'), 4.75);
    });

    test('a cavallo di mezzanotte il giorno dopo; inizio uguale alla fine vale 24 ore', () {
      expect(oreDaOrario('23:30 - 7:00'), 7.5);
      expect(oreDaOrario('20:00 - 06:00'), 10);
      expect(oreDaOrario('17:00-0:00'), 7);
      expect(oreDaOrario('8:00 - 8:00'), 24);
    });

    test('null senza un intervallo riconoscibile', () {
      expect(oreDaOrario(''), isNull);
      expect(oreDaOrario(null), isNull);
      expect(oreDaOrario('mattina'), isNull);
      expect(oreDaOrario('25:00 - 26:00'), isNull);
      expect(oreDaOrario('8:75 - 9:00'), isNull);
    });

    test('il risultato si scrive nel campo Ore', () {
      expect(formatOre(oreDaOrario('23:30 - 7:00')), '7h 30m');
    });
  });
}
