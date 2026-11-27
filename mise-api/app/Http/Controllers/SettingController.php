<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Services\RecipeConverter;
use Illuminate\Http\Request;

/**
 * Petit magasin clé/valeur pour la config globale de l'app (ex. IP de l'imprimante d'étiquettes)
 * — réservé à l'admin/dashboard, mise-public n'y touche jamais directement (voir
 * LabelPrintController, qui lit l'IP côté serveur pour imprimer).
 */
class SettingController extends Controller
{
    /** Réglages secrets, gérés par leur propre contrôleur : jamais listés ni écrits ici. */
    private const PRIVATE_KEYS = [RecipeConverter::SETTING_KEY];

    public function index()
    {
        return Setting::whereNotIn('key', self::PRIVATE_KEYS)->get(['key', 'value']);
    }

    public function update(Request $request, string $key)
    {
        abort_if(in_array($key, self::PRIVATE_KEYS, true), 404);

        $validated = $request->validate([
            'value' => ['nullable', 'string', 'max:255'],
        ]);

        Setting::set($key, $validated['value'] ?? null);

        return ['key' => $key, 'value' => $validated['value'] ?? null];
    }
}
