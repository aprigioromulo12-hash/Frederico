import {Routes} from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Ødominio — 00_48 Cérebro Real',
    loadComponent: () =>
      import('./pages/terminal-workspace/terminal-workspace').then(
        (m) => m.TerminalWorkspace,
      ),
  },
  {
    path: 'downloads',
    title: 'Ødominio — Central de Downloads (Sem Dependências)',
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
