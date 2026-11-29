import 'package:flutter/material.dart';
import '../db/models.dart';
import '../utils/format.dart';
import '../utils/theme.dart';

/// Card di un'assistenza: numero progressivo, data, associazione e ore.
/// Speculare a TurnoCard (senza tipologie/servizi, che le assistenze non
/// hanno) e condivisa tra la lista assistenze, la sua vista calendario e le
/// viste filtrate: prima era duplicata in due schermate e solo la card dei
/// turni prendeva il colore dell'associazione.
class AssistenzaCard extends StatelessWidget {
  final Assistenza assistenza;
  final VoidCallback onTap;
  const AssistenzaCard({super.key, required this.assistenza, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final a = assistenza;
    // Numero progressivo colorato con il colore dell'associazione se
    // impostato, come in TurnoCard, così turni e assistenze della stessa
    // associazione si riconoscono a colpo d'occhio.
    final accent = colorFromHex(a.associazioneColore) ?? kPrimary;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: accent.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: accent.withValues(alpha: 0.4)),
              ),
              alignment: Alignment.center,
              child: Text('#${a.numeroProgressivo ?? '—'}',
                  style: TextStyle(color: accent, fontWeight: FontWeight.bold, fontSize: 13)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(formatDate(a.data), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
                if (a.associazioneNome != null)
                  Text(a.associazioneNome!, style: TextStyle(color: coloreTesto(context, 0.54), fontSize: 12)),
              ]),
            ),
            Text(formatOre(a.ore), style: const TextStyle(color: kPrimary, fontWeight: FontWeight.w600)),
          ]),
        ),
      ),
    );
  }
}
