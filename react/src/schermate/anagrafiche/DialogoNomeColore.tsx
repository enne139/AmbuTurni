import Check from '@mui/icons-material/Check'
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { PALETTE } from '../../tema'

// Dialogo per nome e colore di una voce delle Anagrafiche (tipologie).

export type DialogoColore = {
  titolo: string
  nome: string
  colore: string | null
  salva: (nome: string, colore: string | null) => Promise<void>
}

export function DialogoNomeColore(p: DialogoColore & { chiudi: () => void }) {
  const [nome, setNome] = useState(p.nome)
  const [colore, setColore] = useState(p.colore)
  return (
    <Dialog open onClose={p.chiudi} fullWidth maxWidth="xs">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!nome.trim()) return
          p.chiudi()
          void p.salva(nome.trim(), colore)
        }}
      >
        <DialogTitle>{p.titolo}</DialogTitle>
        <DialogContent>
          <TextField sx={{ mt: 1 }} label="Nome" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
          <Typography color="text.secondary" sx={{ fontSize: 12, mt: 2, mb: 1 }}>
            Colore
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {PALETTE.map((hex) => {
              const sel = colore === hex
              return (
                <ButtonBase
                  key={hex}
                  aria-label={hex}
                  // Toccare quello scelto lo toglie (nessun colore).
                  onClick={() => setColore(sel ? null : hex)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: hex,
                    border: sel ? 3 : 0,
                    borderColor: 'text.primary',
                    color: 'text.primary',
                  }}
                >
                  {sel && <Check sx={{ fontSize: 16 }} />}
                </ButtonBase>
              )
            })}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={p.chiudi}>Annulla</Button>
          <Button type="submit" disabled={!nome.trim()}>
            Salva
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
