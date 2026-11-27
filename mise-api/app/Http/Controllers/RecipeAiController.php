<?php

namespace App\Http\Controllers;

use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;
use Anthropic\Core\Exceptions\AuthenticationException;
use Anthropic\Core\Exceptions\PermissionDeniedException;
use Anthropic\Core\Exceptions\RateLimitException;
use App\Services\RecipeConverter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Onglet « Copier une recette » de l'import de fiches techniques (dashboard, admin uniquement).
 * La clé API ne transite qu'à l'enregistrement : elle n'est jamais renvoyée, ni ici ni par
 * GET /settings (voir SettingController).
 */
class RecipeAiController extends Controller
{
    public function __construct(private readonly RecipeConverter $converter)
    {
    }

    public function status()
    {
        return $this->statusPayload();
    }

    public function updateKey(Request $request)
    {
        $validated = $request->validate([
            'api_key' => ['nullable', 'string', 'starts_with:sk-ant-', 'max:500'],
        ], [
            'api_key.starts_with' => 'Une clé API Anthropic commence par « sk-ant- ».',
        ]);

        $this->converter->saveKey($validated['api_key'] ?? null);

        return $this->statusPayload();
    }

    public function convert(Request $request)
    {
        $validated = $request->validate([
            'text' => ['required', 'string', 'max:100000'],
            'servings' => ['required', 'integer', 'between:1,500'],
        ]);

        if (! $this->converter->isConfigured()) {
            return response()->json(['message' => 'Aucune clé API Claude enregistrée (Paramètres → Assistant Claude).'], 422);
        }

        // Une conversion prend souvent 20 à 60 s, au-delà des 30 s par défaut de PHP.
        set_time_limit(180);

        try {
            $result = $this->converter->convert($validated['text'], (int) $validated['servings']);
        } catch (AuthenticationException|PermissionDeniedException) {
            return response()->json(['message' => 'La clé API Claude est refusée : vérifiez-la dans Paramètres → Assistant Claude.'], 422);
        } catch (RateLimitException) {
            return response()->json(['message' => 'Trop de demandes envoyées à Claude, réessayez dans une minute.'], 429);
        } catch (APIStatusException $e) {
            Log::warning('Conversion de recette : erreur API Claude', ['status' => $e->getCode(), 'message' => $e->getMessage()]);

            return response()->json(['message' => 'Claude a renvoyé une erreur, réessayez dans un instant.'], 502);
        } catch (APIConnectionException) {
            return response()->json(['message' => 'Impossible de joindre Claude (connexion internet du serveur ?).'], 502);
        }

        if ($result['refused']) {
            return response()->json(['message' => 'Claude a refusé de traiter ce texte.'], 422);
        }

        if (! $result['markdown'] || ! str_starts_with($result['markdown'], '#')) {
            return response()->json(['message' => 'Aucune recette reconnue dans le texte collé.'], 422);
        }

        if ($result['truncated']) {
            return response()->json(['message' => 'La réponse de Claude a été coupée (texte trop long) : essayez avec une seule recette à la fois.'], 422);
        }

        return ['markdown' => $result['markdown']];
    }

    private function statusPayload(): array
    {
        return [
            'configured' => $this->converter->isConfigured(),
            'key_hint' => $this->converter->keyHint(),
        ];
    }
}
