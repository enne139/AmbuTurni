import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../db/helpers.dart';
import '../../db/models.dart';
import '../../providers/app_provider.dart';
import '../../utils/theme.dart';
import '../../widgets/assistenza_card.dart';
import '../../widgets/turno_card.dart';
import '../assistenze/assistenza_detail.dart';
import '../turni/turno_detail.dart';

/// Elenco di turni e assistenze in cui compare una determinata [Persona],
/// raggiungibile con un tap dalla lista Persone in Anagrafiche.
class TurniPersonaScreen extends StatefulWidget {
  final Persona persona;
  const TurniPersonaScreen({super.key, required this.persona});

  @override
  State<TurniPersonaScreen> createState() => _TurniPersonaScreenState();
}

class _TurniPersonaScreenState extends State<TurniPersonaScreen> {
  List<Turno> _turni = [];
  List<Assistenza> _assistenze = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _carica();
  }

  Future<void> _carica() async {
    final turni = await getTurniPerPersona(widget.persona.id);
    final assistenze = await getAssistenzePerPersona(widget.persona.id);
    if (!mounted) return;
    setState(() {
      _turni = turni;
      _assistenze = assistenze;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final anag = context.watch<AnagraficheProvider>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.persona.nomeCompleto)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : (_turni.isEmpty && _assistenze.isEmpty)
              ? Center(
                  child: Text('Nessun turno o assistenza trovati', style: TextStyle(color: coloreTesto(context, 0.54))),
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                  children: [
                    if (_turni.isNotEmpty) ...[
                      _SezioneTitolo('Turni (${_turni.length})'),
                      ..._turni.map((t) => TurnoCard(
                            turno: t,
                            anag: anag,
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => TurnoDetail(turnoId: t.id)),
                            ),
                          )),
                      const SizedBox(height: 12),
                    ],
                    if (_assistenze.isNotEmpty) ...[
                      _SezioneTitolo('Assistenze (${_assistenze.length})'),
                      ..._assistenze.map((a) => AssistenzaCard(
                            assistenza: a,
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => AssistenzaDetail(assistenzaId: a.id)),
                            ),
                          )),
                    ],
                  ],
                ),
    );
  }
}

/// Elenco dei turni in cui compare un determinato [Ospedale] (tramite i suoi servizi),
/// raggiungibile con un tap dalla lista Ospedali in Anagrafiche.
class TurniOspedaleScreen extends StatefulWidget {
  final Ospedale ospedale;
  const TurniOspedaleScreen({super.key, required this.ospedale});

  @override
  State<TurniOspedaleScreen> createState() => _TurniOspedaleScreenState();
}

class _TurniOspedaleScreenState extends State<TurniOspedaleScreen> {
  List<Turno> _turni = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _carica();
  }

  Future<void> _carica() async {
    final turni = await getTurniPerOspedale(widget.ospedale.id);
    if (!mounted) return;
    setState(() {
      _turni = turni;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final anag = context.watch<AnagraficheProvider>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.ospedale.label)),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _turni.isEmpty
              ? Center(child: Text('Nessun turno trovato', style: TextStyle(color: coloreTesto(context, 0.54))))
              : ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                  itemCount: _turni.length,
                  itemBuilder: (ctx, i) {
                    final t = _turni[i];
                    return TurnoCard(
                      turno: t,
                      anag: anag,
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => TurnoDetail(turnoId: t.id)),
                      ),
                    );
                  },
                ),
    );
  }
}

class _SezioneTitolo extends StatelessWidget {
  final String titolo;
  const _SezioneTitolo(this.titolo);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
      child: Text(titolo, style: const TextStyle(color: kPrimary, fontWeight: FontWeight.w600, fontSize: 14)),
    );
  }
}
