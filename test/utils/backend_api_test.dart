// Test del client del backend condiviso ospedali (lib/utils/backend_api.dart).
// Il server viene simulato con MockClient (package:http/testing): si
// verifica la richiesta (URL, query) e il parsing.
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:ambu_turni/utils/backend_api.dart';

http.Response _json(Object body, int status) =>
    http.Response.bytes(utf8.encode(jsonEncode(body)), status,
        headers: {'content-type': 'application/json; charset=utf-8'});

BackendApi _api(http.Response risposta, List<http.Request> richieste) => BackendApi(
      baseUrl: 'https://backend.test',
      client: MockClient((req) async {
        richieste.add(req);
        return risposta;
      }),
    );

void main() {
  group('normalizzaUrl', () {
    test('aggiunge https:// se manca lo schema', () {
      expect(BackendApi.normalizzaUrl('backend.esempio.it'), 'https://backend.esempio.it');
    });

    test('rimuove gli slash finali', () {
      expect(BackendApi.normalizzaUrl('https://backend.test///'), 'https://backend.test');
    });
  });

  group('getOspedali', () {
    test('chiama GET /api/ospedali senza query se citta è assente', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([], 200), richieste);
      await api.getOspedali();
      expect(richieste, hasLength(1));
      expect(richieste.first.method, 'GET');
      expect(richieste.first.url.toString(), 'https://backend.test/api/ospedali');
    });

    test('passa citta come query param', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([], 200), richieste);
      await api.getOspedali(citta: 'Milano');
      expect(richieste.single.url.queryParameters['citta'], 'Milano');
    });

    test('citta vuota o solo spazi non viene passata come query', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([], 200), richieste);
      await api.getOspedali(citta: '   ');
      expect(richieste.single.url.queryParameters.containsKey('citta'), isFalse);
    });

    test('passa regione come query param', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([], 200), richieste);
      await api.getOspedali(regione: 'Lombardia');
      expect(richieste.single.url.queryParameters['regione'], 'Lombardia');
    });

    test('regione vuota o solo spazi non viene passata come query', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([], 200), richieste);
      await api.getOspedali(regione: '   ');
      expect(richieste.single.url.queryParameters.containsKey('regione'), isFalse);
    });

    test('parsa l\'elenco ospedali', () async {
      final api = _api(
        _json([
          {'id': '1', 'nome': 'Ospedale A', 'via': 'Via Roma 1', 'citta': 'Milano', 'lat': 45.46, 'lng': 9.19},
          {'id': '2', 'nome': 'Ospedale B', 'citta': 'Milano'},
        ], 200),
        [],
      );
      final lista = await api.getOspedali(citta: 'Milano');
      expect(lista, hasLength(2));
      expect(lista.first['nome'], 'Ospedale A');
      expect(lista.last['via'], isNull);
    });

    test('risposta non-lista lancia BackendApiException', () async {
      final api = _api(_json({'error': 'boom'}, 200), []);
      expect(() => api.getOspedali(), throwsA(isA<BackendApiException>()));
    });

    test('errore HTTP con {"error": ...} riporta il messaggio del server', () async {
      final api = _api(_json({'error': 'fuori servizio'}, 503), []);
      expect(
        () => api.getOspedali(),
        throwsA(isA<BackendApiException>()
            .having((e) => e.message, 'message', contains('503'))
            .having((e) => e.message, 'message', contains('fuori servizio'))),
      );
    });

    test('body d\'errore non JSON non fa crashare', () async {
      final api = _api(http.Response('<html>Bad Gateway</html>', 502), []);
      expect(
        () => api.getOspedali(),
        throwsA(isA<BackendApiException>().having((e) => e.message, 'message', contains('502'))),
      );
    });
  });

  group('verificaConnessione', () {
    test('chiama GET /api/health e restituisce true su 200', () async {
      final richieste = <http.Request>[];
      final api = _api(_json({'status': 'ok'}, 200), richieste);
      expect(await api.verificaConnessione(), isTrue);
      expect(richieste.single.url.toString(), 'https://backend.test/api/health');
    });

    test('restituisce false su un codice diverso da 200 (nessuna eccezione)', () async {
      final api = _api(_json({'error': 'giù'}, 503), []);
      expect(await api.verificaConnessione(), isFalse);
    });

    test('restituisce false se la connessione fallisce (nessuna eccezione propagata)', () async {
      final api = BackendApi(
        baseUrl: 'https://backend.test',
        client: MockClient((req) async => throw Exception('connessione rifiutata')),
      );
      expect(await api.verificaConnessione(), isFalse);
    });
  });

  group('getCitta', () {
    test('chiama GET /api/citta e parsa l\'elenco', () async {
      final richieste = <http.Request>[];
      final api = _api(_json(['Milano', 'Roma'], 200), richieste);
      final citta = await api.getCitta();
      expect(citta, ['Milano', 'Roma']);
      expect(richieste.single.url.toString(), 'https://backend.test/api/citta');
    });

    test('elenco vuoto', () async {
      final api = _api(_json([], 200), []);
      expect(await api.getCitta(), isEmpty);
    });

    test('risposta non-lista lancia BackendApiException', () async {
      final api = _api(_json({'error': 'boom'}, 200), []);
      expect(() => api.getCitta(), throwsA(isA<BackendApiException>()));
    });

    test('errore HTTP riporta il messaggio del server', () async {
      final api = _api(_json({'error': 'fuori servizio'}, 500), []);
      expect(
        () => api.getCitta(),
        throwsA(isA<BackendApiException>().having((e) => e.message, 'message', contains('fuori servizio'))),
      );
    });
  });

  group('getRegioni', () {
    test('chiama GET /api/regioni e parsa l\'elenco', () async {
      final richieste = <http.Request>[];
      final api = _api(_json(['Lombardia', 'Veneto'], 200), richieste);
      final regioni = await api.getRegioni();
      expect(regioni, ['Lombardia', 'Veneto']);
      expect(richieste.single.url.toString(), 'https://backend.test/api/regioni');
    });

    test('errore HTTP riporta il messaggio del server', () async {
      final api = _api(_json({'error': 'fuori servizio'}, 500), []);
      expect(
        () => api.getRegioni(),
        throwsA(isA<BackendApiException>().having((e) => e.message, 'message', contains('fuori servizio'))),
      );
    });
  });

  group('getFogli', () {
    test('chiama GET /api/fogli con Authorization e restituisce una mappa chiave->url', () async {
      final richieste = <http.Request>[];
      final api = _api(
        _json([
          {'chiave': '2026-07', 'url': 'https://esempio.it/luglio'},
          {'chiave': '2026-06', 'url': 'https://esempio.it/giugno'},
        ], 200),
        richieste,
      );
      final fogli = await api.getFogli('abc');
      expect(fogli, {'2026-07': 'https://esempio.it/luglio', '2026-06': 'https://esempio.it/giugno'});
      expect(richieste.single.url.toString(), 'https://backend.test/api/fogli');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
    });

    test('righe senza chiave o url valide vengono ignorate', () async {
      final api = _api(
        _json([
          {'chiave': '2026-07'},
          {'url': 'https://esempio.it/senza-chiave'},
        ], 200),
        [],
      );
      expect(await api.getFogli('abc'), isEmpty);
    });
  });

  group('getMateriali', () {
    test('chiama GET /api/materiali e parsa l\'elenco', () async {
      final richieste = <http.Request>[];
      final api = _api(
        _json([
          {'id': '1', 'nome': 'Garze'},
          {'id': '2', 'nome': 'Guanti'},
        ], 200),
        richieste,
      );
      final lista = await api.getMateriali();
      expect(lista, hasLength(2));
      expect(lista.first['nome'], 'Garze');
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali');
    });
  });

  group('getRepositoryFormazione', () {
    test('chiama GET /api/repository-formazione con Authorization e restituisce l\'url', () async {
      final richieste = <http.Request>[];
      final api = _api(
        _json({'url': 'https://esempio.it/formazione', 'updated_at': '2026-07-20T10:00:00Z'}, 200),
        richieste,
      );
      expect(await api.getRepositoryFormazione(token: 'abc'), 'https://esempio.it/formazione');
      expect(richieste.single.url.toString(), 'https://backend.test/api/repository-formazione');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
    });

    test('url assente o vuoto restituisce null (mai configurato)', () async {
      final api = _api(_json({'url': ''}, 200), []);
      expect(await api.getRepositoryFormazione(token: 'abc'), isNull);
    });

    test('risposta non-oggetto lancia BackendApiException', () async {
      final api = _api(_json([], 200), []);
      expect(() => api.getRepositoryFormazione(token: 'abc'), throwsA(isA<BackendApiException>()));
    });

    test('errore HTTP riporta il messaggio del server', () async {
      final api = _api(_json({'error': 'fuori servizio'}, 500), []);
      expect(
        () => api.getRepositoryFormazione(token: 'abc'),
        throwsA(isA<BackendApiException>().having((e) => e.message, 'message', contains('fuori servizio'))),
      );
    });

    test('401 lancia BackendApiUnauthorized (per il logout automatico)', () async {
      final api = _api(_json({'error': 'Token mancante o non valido'}, 401), []);
      expect(() => api.getRepositoryFormazione(token: 'scaduto'), throwsA(isA<BackendApiUnauthorized>()));
    });
  });

  group('loginUtente', () {
    test('chiama POST /api/utenti/login col body corretto', () async {
      final richieste = <http.Request>[];
      final api = _api(_json({'token': 'jwt-utente', 'deveCambiarePassword': true}, 200), richieste);
      final risultato = await api.loginUtente(username: 'volontario1', password: 'temp123');
      expect(risultato.token, 'jwt-utente');
      expect(risultato.deveCambiarePassword, isTrue);
      expect(richieste.single.method, 'POST');
      expect(richieste.single.url.toString(), 'https://backend.test/api/utenti/login');
      expect(jsonDecode(richieste.single.body), {'username': 'volontario1', 'password': 'temp123'});
    });

    test('deveCambiarePassword assente viene letto come false', () async {
      final api = _api(_json({'token': 'jwt-utente'}, 200), []);
      final risultato = await api.loginUtente(username: 'u', password: 'p');
      expect(risultato.deveCambiarePassword, isFalse);
    });

    test('credenziali non valide (401) lanciano BackendApiUnauthorized', () async {
      final api = _api(_json({'error': 'Credenziali non valide'}, 401), []);
      expect(
        () => api.loginUtente(username: 'u', password: 'sbagliata'),
        throwsA(isA<BackendApiUnauthorized>()),
      );
    });
  });

  group('cambiaPassword', () {
    test('chiama PUT /api/utenti/password con Authorization e body corretti', () async {
      final richieste = <http.Request>[];
      final api = _api(_json({'ok': true}, 200), richieste);
      await api.cambiaPassword(token: 'abc', passwordAttuale: 'vecchia', passwordNuova: 'nuovaLunga1');
      expect(richieste.single.method, 'PUT');
      expect(richieste.single.url.toString(), 'https://backend.test/api/utenti/password');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
      expect(jsonDecode(richieste.single.body), {'passwordAttuale': 'vecchia', 'passwordNuova': 'nuovaLunga1'});
    });

    test('password attuale errata riporta il messaggio del server', () async {
      final api = _api(_json({'error': 'password attuale errata'}, 400), []);
      expect(
        () => api.cambiaPassword(token: 'abc', passwordAttuale: 'x', passwordNuova: 'nuovaLunga1'),
        throwsA(isA<BackendApiException>().having((e) => e.message, 'message', contains('password attuale errata'))),
      );
    });
  });

  group('getComunicati', () {
    test('chiama GET /api/comunicati con Authorization e restituisce l\'elenco', () async {
      final richieste = <http.Request>[];
      final api = _api(
        _json([
          {'id': '1', 'fileName': '20260115_001_assemblea.pdf', 'fileSize': 1234},
        ], 200),
        richieste,
      );
      final lista = await api.getComunicati(token: 'abc');
      expect(lista, hasLength(1));
      expect(lista.first['fileName'], '20260115_001_assemblea.pdf');
      expect(richieste.single.url.toString(), 'https://backend.test/api/comunicati');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
    });
  });

  group('getComunicatoFile', () {
    test('chiama GET /api/comunicati/:id/file con Authorization e restituisce i byte', () async {
      final richieste = <http.Request>[];
      final bytes = utf8.encode('%PDF-contenuto-finto');
      final api = BackendApi(
        baseUrl: 'https://backend.test',
        client: MockClient((req) async {
          richieste.add(req);
          return http.Response.bytes(bytes, 200);
        }),
      );
      final risultato = await api.getComunicatoFile(token: 'abc', id: 'xyz');
      expect(risultato, bytes);
      expect(richieste.single.url.toString(), 'https://backend.test/api/comunicati/xyz/file');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
    });
  });

  group('getMezzi', () {
    test('chiama GET /api/mezzi senza token e restituisce i nomi ordinati', () async {
      final richieste = <http.Request>[];
      final api = _api(
        _json([
          {'id': '1', 'nome': '12'},
          {'id': '2', 'nome': '07'},
        ], 200),
        richieste,
      );
      expect(await api.getMezzi(), ['07', '12']);
      expect(richieste.single.method, 'GET');
      expect(richieste.single.url.toString(), 'https://backend.test/api/mezzi');
      expect(richieste.single.headers.containsKey('Authorization'), isFalse);
    });

    test('risposta non-lista lancia BackendApiException', () async {
      final api = _api(_json({'nome': '12'}, 200), []);
      expect(api.getMezzi(), throwsA(isA<BackendApiException>()));
    });
  });

  group('materiali usati condivisi', () {
    final riga = {
      'id': 'mu1',
      'materiale': 'Garze',
      'quantita': 2,
      'mezzo': '12',
      'creatoDa': 'mario',
      'createdAt': '2026-10-28T10:15:00Z',
    };

    test('getMaterialiCondivisi: GET con Authorization, righe non valide scartate', () async {
      final richieste = <http.Request>[];
      final api = _api(_json([riga, {'id': 'senza-materiale'}], 200), richieste);
      final lista = await api.getMaterialiCondivisi(token: 'abc');
      expect(lista.single.id, 'mu1');
      expect(lista.single.creatoDa, 'mario');
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali-usati');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
    });

    test('getMaterialiCondivisi: 401 lancia BackendApiUnauthorized', () async {
      final api = _api(_json({'error': 'Token mancante o non valido'}, 401), []);
      expect(api.getMaterialiCondivisi(token: 'scaduto'), throwsA(isA<BackendApiUnauthorized>()));
    });

    test('creaMaterialeCondiviso: POST col body e restituisce la riga creata', () async {
      final richieste = <http.Request>[];
      final api = _api(_json(riga, 201), richieste);
      final dati = {'materiale': 'Garze', 'quantita': 2, 'mezzo': '12'};
      final mu = await api.creaMaterialeCondiviso(token: 'abc', dati: dati);
      expect(mu.id, 'mu1');
      expect(richieste.single.method, 'POST');
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali-usati');
      expect(richieste.single.headers['Authorization'], 'Bearer abc');
      expect(jsonDecode(richieste.single.body), dati);
    });

    test('aggiornaMaterialeCondiviso: PUT su /:id', () async {
      final richieste = <http.Request>[];
      final api = _api(_json(riga, 200), richieste);
      await api.aggiornaMaterialeCondiviso(token: 'abc', id: 'mu1', dati: {'materiale': 'Garze', 'quantita': 2});
      expect(richieste.single.method, 'PUT');
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali-usati/mu1');
    });

    test('aggiornaMaterialeCondiviso: 404 lancia BackendApiNotFound (già ripristinato)', () async {
      final api = _api(_json({'error': 'Materiale già ripristinato da qualcun altro'}, 404), []);
      expect(
        api.aggiornaMaterialeCondiviso(token: 'abc', id: 'mu1', dati: {}),
        throwsA(isA<BackendApiNotFound>()),
      );
    });

    test('variaQuantitaMaterialeCondiviso: manda il delta, non il valore', () async {
      final richieste = <http.Request>[];
      final api = _api(_json({...riga, 'quantita': 3}, 200), richieste);
      final mu = await api.variaQuantitaMaterialeCondiviso(token: 'abc', id: 'mu1', delta: 1);
      expect(mu.quantita, 3);
      expect(richieste.single.method, 'POST');
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali-usati/mu1/quantita');
      expect(jsonDecode(richieste.single.body), {'delta': 1});
    });

    test('ripristinaMaterialiCondivisi: manda gli id e restituisce quanti esistevano', () async {
      final richieste = <http.Request>[];
      final api = _api(_json({'eliminati': 1}, 200), richieste);
      final eliminati = await api.ripristinaMaterialiCondivisi(token: 'abc', ids: ['mu1', 'mu2']);
      expect(eliminati, 1);
      expect(richieste.single.url.toString(), 'https://backend.test/api/materiali-usati/ripristina');
      expect(jsonDecode(richieste.single.body), {'ids': ['mu1', 'mu2']});
    });
  });

  group('messaggioErroreBackend', () {
    test('le eccezioni API passano il loro messaggio', () {
      expect(messaggioErroreBackend(const BackendApiException('ciao')), 'ciao');
    });

    test('le altre eccezioni diventano un messaggio di rete generico', () {
      expect(messaggioErroreBackend(Exception('socket')), contains('Impossibile contattare il server'));
    });
  });
}
