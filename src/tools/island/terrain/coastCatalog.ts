import pieces from '../../../../data/coast-pieces.json'

// A piece is the coast of one edge acre, in one of the shapes of the game. /island/lab edits them.

export type CoastSlot = 'NW' | 'N0' | 'N1' | 'N2' | 'N3' | 'N4' | 'NE' | 'W0' | 'W1' | 'W2' | 'W3' | 'E0' | 'E1' | 'E2' | 'E3' | 'SW' | 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'SE'
/** `covers`: 3 digits per cell, grass, beach, rock (`Cover`). `tall` and `slopes`: one digit per cell, the shape of the tall rock and of the slope in the rock. The category gives the pier (`_Pier`) and the river mouth (`_River`). */
export type CoastPieceDef = { name: string; category: string; covers: string[]; tall: string[]; slopes: string[] }
export type CoastLayout = { name: string; slots: Record<CoastSlot, string> }

/** Acre [column, row] of each edge slot, in the 7×6 grid. */
export const COAST_SLOTS: Record<CoastSlot, [number, number]> = {
  NW: [0, 0], N0: [1, 0], N1: [2, 0], N2: [3, 0], N3: [4, 0], N4: [5, 0], NE: [6, 0],
  W0: [0, 1], W1: [0, 2], W2: [0, 3], W3: [0, 4],
  E0: [6, 1], E1: [6, 2], E2: [6, 3], E3: [6, 4],
  SW: [0, 5], S0: [1, 5], S1: [2, 5], S2: [3, 5], S3: [4, 5], S4: [5, 5], SE: [6, 5],
}

export const COAST_LAYOUTS: CoastLayout[] = [
  {
    name: '01',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_NorthEnd', W1: 'W_SouthEnd', W2: 'W_Beach', W3: 'W_Rocks',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_Peninsula', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '02',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_Beach', W2: 'W_Peninsula', W3: 'W_Beach',
      E0: 'E_NorthEnd', E1: 'E_SouthEnd', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '03',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_NorthEnd', W2: 'W_SouthEnd', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_Peninsula', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '04',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_Beach', W3: 'W_Peninsula',
      E0: 'E_Rocks', E1: 'E_NorthEnd', E2: 'E_SouthEnd', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '05',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_Beach', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Peninsula', E1: 'E_Beach', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '06',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Peninsula', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '07',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_NorthEnd', W1: 'W_SouthEnd', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Peninsula', E1: 'E_Beach', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '08',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_Beach', W2: 'W_Beach', W3: 'W_Rocks',
      E0: 'E_NorthEnd', E1: 'E_SouthEnd', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '09',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_NorthEnd', W2: 'W_SouthEnd', W3: 'W_Rocks',
      E0: 'E_Rocks', E1: 'E_Beach', E2: 'E_Beach', E3: 'E_Peninsula',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_Beach', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '10',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_Rocks', W2: 'W_Beach', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_NorthEnd', E2: 'E_SouthEnd', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Beach',
    },
  },
  {
    name: '11',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_Peninsula', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '12',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_Beach', W2: 'W_Beach', W3: 'W_Peninsula',
      E0: 'E_Rocks', E1: 'E_Beach', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Beach', S0: 'S_River', S1: 'S_Beach', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_River', SE: 'SE_Pier',
    },
  },
  {
    name: '13',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_River', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_NorthEnd', E1: 'E_SouthEnd', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '14',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_River', W2: 'W_Beach', W3: 'W_Rocks',
      E0: 'E_Rocks', E1: 'E_NorthEnd', E2: 'E_SouthEnd', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '15',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_SecretBeach', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_River', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '16',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_Peninsula', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '17',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_River', W2: 'W_Beach', W3: 'W_Peninsula',
      E0: 'E_NorthEnd', E1: 'E_SouthEnd', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '18',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_SecretBeach', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Rocks', W3: 'W_Peninsula',
      E0: 'E_Beach', E1: 'E_NorthEnd', E2: 'E_SouthEnd', E3: 'E_Rocks',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '19',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Rocks', W3: 'W_Peninsula',
      E0: 'E_Beach', E1: 'E_Rocks', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '20',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Beach', W3: 'W_Rocks',
      E0: 'E_Peninsula', E1: 'E_Beach', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '21',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_SecretBeach', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_River', W2: 'W_Peninsula', W3: 'W_Beach',
      E0: 'E_NorthEnd', E1: 'E_SouthEnd', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '22',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Peninsula', W3: 'W_Rocks',
      E0: 'E_Beach', E1: 'E_NorthEnd', E2: 'E_SouthEnd', E3: 'E_Rocks',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '23',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_SecretBeach', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_River', W2: 'W_Peninsula', W3: 'W_Rocks',
      E0: 'E_Rocks', E1: 'E_Beach', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Beach', S0: 'S_Beach', S1: 'S_Airport_L', S2: 'S_Airport_R', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '24',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_SecretBeach', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_River', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Beach', E1: 'E_Peninsula', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Beach', S0: 'S_Airport_L', S1: 'S_Airport_R', S2: 'S_Beach', S3: 'S_River', S4: 'S_Beach', SE: 'SE_Pier',
    },
  },
  {
    name: '25',
    slots: {
      NW: 'NW_Rocks', N0: 'N_SecretBeach', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_NorthEnd', W1: 'W_SouthEnd', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Peninsula', E1: 'E_River', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '26',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_NorthEnd', W2: 'W_SouthEnd', W3: 'W_Rocks',
      E0: 'E_Peninsula', E1: 'E_River', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '27',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Peninsula', E1: 'E_River', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '28',
    slots: {
      NW: 'NW_Rocks', N0: 'N_SecretBeach', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Peninsula', W1: 'W_Rocks', W2: 'W_Beach', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Beach', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '29',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_NorthEnd', W1: 'W_SouthEnd', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Rocks', E3: 'E_Peninsula',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
  {
    name: '30',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_NorthEnd', W2: 'W_SouthEnd', W3: 'W_Rocks',
      E0: 'E_Rocks', E1: 'E_River', E2: 'E_Beach', E3: 'E_Peninsula',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
  {
    name: '31',
    slots: {
      NW: 'NW_Rocks', N0: 'N_SecretBeach', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Rocks', E3: 'E_Peninsula',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
  {
    name: '32',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Rocks', W1: 'W_Peninsula', W2: 'W_Beach', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Rocks', E3: 'E_Beach',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
  {
    name: '33',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_NorthEnd', W1: 'W_SouthEnd', W2: 'W_Rocks', W3: 'W_Beach',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Peninsula', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '34',
    slots: {
      NW: 'NW_Rocks', N0: 'N_SecretBeach', N1: 'N_Rocks', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_NorthEnd', W2: 'W_SouthEnd', W3: 'W_Beach',
      E0: 'E_Rocks', E1: 'E_River', E2: 'E_Peninsula', E3: 'E_Beach',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
  {
    name: '35',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_SecretBeach', N2: 'N_Rocks', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_NorthEnd', W3: 'W_SouthEnd',
      E0: 'E_Beach', E1: 'E_River', E2: 'E_Peninsula', E3: 'E_Rocks',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Airport_L', S3: 'S_Airport_R', S4: 'S_Beach', SE: 'SE_Beach',
    },
  },
  {
    name: '36',
    slots: {
      NW: 'NW_Rocks', N0: 'N_Rocks', N1: 'N_Rocks', N2: 'N_SecretBeach', N3: 'N_Rocks', N4: 'N_Rocks', NE: 'NE_Rocks',
      W0: 'W_Beach', W1: 'W_Rocks', W2: 'W_Peninsula', W3: 'W_Beach',
      E0: 'E_Rocks', E1: 'E_River', E2: 'E_NorthEnd', E3: 'E_SouthEnd',
      SW: 'SW_Pier', S0: 'S_Beach', S1: 'S_River', S2: 'S_Beach', S3: 'S_Airport_L', S4: 'S_Airport_R', SE: 'SE_Beach',
    },
  },
]

export const COAST_PIECE_DEFS = pieces as CoastPieceDef[]
