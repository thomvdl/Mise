import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface SettingsLink {
  label: string;
  description: string;
  path: string;
}

@Component({
  selector: 'app-parametres',
  imports: [RouterLink],
  templateUrl: './parametres.html',
  styleUrl: './parametres.css',
})
export class Parametres {
  readonly links: SettingsLink[] = [
    { label: 'Catégories', description: 'Catégories des fiches techniques', path: '/categories' },
    { label: 'Stations', description: 'Stations de cuisine', path: '/stations' },
    { label: 'Groupes', description: 'Sous-groupes de brigade/équipe', path: '/groupes' },
    { label: 'Allergènes', description: 'Liste des allergènes', path: '/allergenes' },
    { label: 'Appareils', description: 'Frigos, chambres froides, congélateurs…', path: '/appareils' },
    { label: 'Friteuses', description: 'Friteuses et durée de vie de l\'huile', path: '/friteuses' },
    { label: 'Imprimantes', description: 'Étiqueteuses Zebra et tickets thermiques, par poste', path: '/parametres/impression' },
    { label: "Types d'étiquettes", description: 'Noms, DLC par défaut et icônes des types d\'étiquette', path: '/parametres/types-etiquettes' },
    { label: 'Assistant Claude', description: 'Clé API pour convertir une recette copiée en fiche technique', path: '/parametres/claude' },
  ];
}
