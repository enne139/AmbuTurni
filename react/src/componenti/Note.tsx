import Edit from '@mui/icons-material/Edit'
import { Box, IconButton, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import Markdown from 'react-markdown'
import { CardSezione } from './Elementi'

// Note in markdown, in un file a parte: react-markdown pesa una
// cinquantina di KB e serve solo nel dettaglio di turni e assistenze.

/**
 * Testo in markdown. react-markdown non interpreta l'HTML grezzo: una nota
 * con dei tag resta testo, niente script da un backup preparato male.
 * I link javascript: li toglie già l'urlTransform predefinito.
 */
export function NotaMarkdown({ testo, piccola }: { testo: string; piccola?: boolean }) {
  return (
    <Box
      sx={(t) => ({
        fontSize: piccola ? 12 : 13,
        color: piccola ? 'text.secondary' : 'text.primary',
        wordBreak: 'break-word',
        '& p': { my: 0.5 },
        '& h1': { fontSize: 20 },
        '& h2': { fontSize: 18 },
        '& h3': { fontSize: 16 },
        '& h1, & h2, & h3, & h4, & h5, & h6': { my: 1 },
        '& ul, & ol': { my: 0.5, pl: 3 },
        '& blockquote': { m: 0, pl: 1.5, borderLeft: `3px solid ${t.palette.divider}`, color: 'text.secondary' },
        '& code': { fontFamily: 'monospace', bgcolor: alpha(t.palette.text.primary, 0.12), px: 0.5, borderRadius: 0.5 },
        // Azzurro chiaro sul blu scuro, azzurro scuro sul bianco: #40C4FF su bianco era a 2:1.
        '& a': { color: t.palette.mode === 'dark' ? '#40C4FF' : '#0277BD' },
      })}
    >
      <Markdown
        // Niente immagini: un indirizzo esterno in una nota (anche da un
        // backup) farebbe sapere a quel sito quando la nota viene aperta.
        disallowedElements={['img']}
        components={{
          // I link si aprono fuori dall'app, senza dare accesso alla pagina.
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {testo}
      </Markdown>
    </Box>
  )
}

/** Note di turno o assistenza, con la matita per la modifica rapida. */
export function CardNote({ note, onModifica }: { note: string | null; onModifica: () => void }) {
  return (
    <CardSezione
      titolo="Note"
      azione={
        <IconButton size="small" onClick={onModifica} aria-label="Modifica note">
          <Edit fontSize="small" />
        </IconButton>
      }
    >
      {note ? (
        <NotaMarkdown testo={note} />
      ) : (
        <Typography color="text.disabled" sx={{ fontSize: 13, fontStyle: 'italic' }}>
          Nessuna nota
        </Typography>
      )}
    </CardSezione>
  )
}
