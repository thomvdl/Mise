import { Routes } from '@angular/router';

import {
  allergenConfig,
  categoryConfig,
  groupConfig,
  ingredientCategoryConfig,
  stationConfig,
} from './core/config/simple-entity.config';
import { adminGuard } from './core/guards/admin.guard';

function simpleEntityRoutes(path: string, config: typeof categoryConfig): Routes[number] {
  return {
    path,
    children: [
      {
        path: '',
        loadComponent: () => import('./components/simple-entity/simple-entity-list').then((m) => m.SimpleEntityList),
        data: { config },
      },
      {
        path: 'nouveau',
        loadComponent: () => import('./components/simple-entity/simple-entity-form').then((m) => m.SimpleEntityForm),
        data: { config },
      },
      {
        path: ':id',
        loadComponent: () => import('./components/simple-entity/simple-entity-form').then((m) => m.SimpleEntityForm),
        data: { config },
      },
    ],
  };
}

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login/login').then((m) => m.Login) },

  {
    path: '',
    canActivate: [adminGuard],
    children: [
      { path: '', loadComponent: () => import('./components/home/home').then((m) => m.Home) },

      {
        path: 'fiche-techniques',
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./components/fiche-technique-list/fiche-technique-list').then((m) => m.FicheTechniqueList),
          },
          {
            path: 'nouveau',
            loadComponent: () =>
              import('./components/fiche-technique-form/fiche-technique-form').then((m) => m.FicheTechniqueForm),
          },
          {
            path: ':id/imprimer',
            loadComponent: () =>
              import('./components/fiche-technique-print/fiche-technique-print').then((m) => m.FicheTechniquePrint),
          },
          {
            path: ':id',
            loadComponent: () =>
              import('./components/fiche-technique-form/fiche-technique-form').then((m) => m.FicheTechniqueForm),
          },
        ],
      },

      {
        path: 'import',
        loadComponent: () =>
          import('./components/fiche-technique-import/fiche-technique-import').then((m) => m.FicheTechniqueImport),
      },

      {
        path: 'menus',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/menu-list/menu-list').then((m) => m.MenuList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/menu-form/menu-form').then((m) => m.MenuForm),
          },
          {
            path: 'import',
            loadComponent: () => import('./components/menu-import/menu-import').then((m) => m.MenuImport),
          },
          {
            path: ':id/imprimer',
            loadComponent: () => import('./components/menu-print/menu-print').then((m) => m.MenuPrint),
          },
          {
            path: ':id/liste-courses',
            loadComponent: () =>
              import('./components/menu-shopping-list/menu-shopping-list').then((m) => m.MenuShoppingList),
          },
          {
            path: ':id/allergenes',
            loadComponent: () =>
              import('./components/menu-allergen-grid/menu-allergen-grid').then((m) => m.MenuAllergenGrid),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/menu-form/menu-form').then((m) => m.MenuForm),
          },
        ],
      },

      {
        path: 'ingredients',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/ingredient-list/ingredient-list').then((m) => m.IngredientList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/ingredient-form/ingredient-form').then((m) => m.IngredientForm),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/ingredient-form/ingredient-form').then((m) => m.IngredientForm),
          },
        ],
      },

      simpleEntityRoutes('categories', categoryConfig),
      simpleEntityRoutes('stations', stationConfig),
      simpleEntityRoutes('groupes', groupConfig),
      simpleEntityRoutes('allergenes', allergenConfig),
      simpleEntityRoutes('categories-ingredients', ingredientCategoryConfig),

      {
        path: 'photos',
        loadComponent: () => import('./components/photo-list/photo-list').then((m) => m.PhotoList),
      },

      {
        path: 'appareils',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/appareil-list/appareil-list').then((m) => m.AppareilList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/appareil-form/appareil-form').then((m) => m.AppareilForm),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/appareil-form/appareil-form').then((m) => m.AppareilForm),
          },
        ],
      },

      {
        path: 'temperatures',
        loadComponent: () =>
          import('./components/temperature-report/temperature-report').then((m) => m.TemperatureReport),
      },

      {
        path: 'friteuses',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/friteuse-list/friteuse-list').then((m) => m.FriteuseList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/friteuse-form/friteuse-form').then((m) => m.FriteuseForm),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/friteuse-form/friteuse-form').then((m) => m.FriteuseForm),
          },
        ],
      },

      {
        path: 'nettoyage',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/nettoyage-list/nettoyage-list').then((m) => m.NettoyageList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/nettoyage-form/nettoyage-form').then((m) => m.NettoyageForm),
          },
          {
            path: 'registre',
            loadComponent: () =>
              import('./components/nettoyage-registre/nettoyage-registre').then((m) => m.NettoyageRegistre),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/nettoyage-form/nettoyage-form').then((m) => m.NettoyageForm),
          },
        ],
      },

      {
        path: 'huile',
        loadComponent: () => import('./components/huile-report/huile-report').then((m) => m.HuileReport),
      },

      {
        path: 'etiquettes',
        loadComponent: () => import('./components/labels/labels').then((m) => m.Labels),
      },

      {
        path: 'etiquettes/listes',
        loadComponent: () => import('./components/label-lists/label-lists').then((m) => m.LabelLists),
      },

      {
        path: 'etiquettes/historique',
        loadComponent: () => import('./components/label-history/label-history').then((m) => m.LabelHistory),
      },

      {
        path: 'discussion',
        loadComponent: () => import('./components/discussion/discussion').then((m) => m.Discussion),
      },

      {
        path: 'notes',
        loadComponent: () => import('./components/notes/notes').then((m) => m.Notes),
      },

      {
        path: 'courses',
        loadComponent: () => import('./components/shopping-list/shopping-list').then((m) => m.ShoppingList),
      },

      {
        path: 'mise-en-place',
        loadComponent: () =>
          import('./components/mise-en-place-list/mise-en-place-list').then((m) => m.MiseEnPlaceList),
      },

      {
        path: 'calendrier',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/event-calendar/event-calendar').then((m) => m.EventCalendar),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/event-form/event-form').then((m) => m.EventForm),
          },
          {
            path: ':id/modifier',
            loadComponent: () => import('./components/event-form/event-form').then((m) => m.EventForm),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/event-view/event-view').then((m) => m.EventView),
          },
        ],
      },

      {
        path: 'parametres',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/parametres/parametres').then((m) => m.Parametres),
          },
          {
            path: 'impression',
            loadComponent: () =>
              import('./components/printer-settings/printer-settings').then((m) => m.PrinterSettings),
          },
          {
            path: 'types-etiquettes',
            loadComponent: () =>
              import('./components/label-type-settings/label-type-settings').then((m) => m.LabelTypeSettings),
          },
          {
            path: 'claude',
            loadComponent: () =>
              import('./components/claude-settings/claude-settings').then((m) => m.ClaudeSettings),
          },
        ],
      },

      {
        path: 'utilisateurs',
        children: [
          {
            path: '',
            loadComponent: () => import('./components/user-list/user-list').then((m) => m.UserList),
          },
          {
            path: 'nouveau',
            loadComponent: () => import('./components/user-form/user-form').then((m) => m.UserForm),
          },
          {
            path: ':id',
            loadComponent: () => import('./components/user-form/user-form').then((m) => m.UserForm),
          },
        ],
      },

      { path: '**', redirectTo: '' },
    ],
  },
];
