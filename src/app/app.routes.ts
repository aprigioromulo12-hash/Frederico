import {Routes} from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'NOCT V12 — 00_48 Cérebro Real',
    loadComponent: () =>
      import('./pages/terminal-workspace/terminal-workspace').then(
        (m) => m.TerminalWorkspace,
      ),
  },
  {
    path: 'downloads',
    title: 'NOCT V12 — Central de Downloads (Sem Dependências)',
    loadComponent: () =>
      import('./pages/downloads-center/downloads-center').then(
        (m) => m.DownloadsCenter,
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
