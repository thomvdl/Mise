<?php

namespace App\Services;

use Anthropic\Client;
use App\Models\Category;
use App\Models\FicheTechnique;
use App\Models\Ingredient;
use App\Models\Setting;
use App\Models\Station;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;

/**
 * Convertit le texte brut d'une recette (page web copiée telle quelle, publicités comprises) en
 * fiche(s) technique(s) au format d'import markdown du dashboard (voir
 * mise-dashboard/src/app/core/utils/fiche-technique-markdown.ts). Le résultat n'est jamais
 * enregistré ici : il repasse par l'aperçu de l'écran d'import, où le chef relit avant de créer.
 */
class RecipeConverter
{
    /** Réglage (table settings) contenant la clé API Anthropic, chiffrée avec APP_KEY. */
    public const SETTING_KEY = 'anthropic_api_key';

    private const MODEL = 'claude-opus-5-5';

    private const SYSTEM_PROMPT = <<<'PROMPT'
Tu convertis des recettes en fiches techniques pour MISE, l'outil de cuisine d'un chef en hôtel. Le texte reçu est souvent une page web copiée en entier : ignore la navigation, les publicités, les commentaires et les recettes suggérées, et ne garde que la recette elle-même. Si le texte contient plusieurs recettes distinctes (ex. un plat et sa sauce), fais une fiche par recette.

Réponds uniquement avec le markdown de la ou des fiches, sans phrase d'introduction ni bloc de code. Format exact, que l'écran d'import analyse ligne par ligne :

# Nom de la fiche
Station: <une station de la liste fournie, sinon omettre la ligne>
Catégorie: <une catégorie de la liste fournie, sinon omettre la ligne>
Portions: <nombre>
Difficulté: <1, 2 ou 3 uniquement>

## Description
<2 à 3 phrases décrivant le plat>

## Matériel
- <équipement>

## Ingrédients
### <Nom du groupe>
- <Nom ingrédient> — <quantité> <unité>

## Mise en place
<texte>

## Étapes
1. <Instruction> (<N> min)
2. <Instruction sans minuteur>

## Dressage
<texte>

## Conseil du chef
<texte>

## HACCP
<texte>

## Conservation
<texte>

Règles :
- Mets la recette à l'échelle du nombre de portions demandé. Si la source n'indique pas son nombre de portions, déduis-le des quantités (ex. 75 g de riz ou 150 à 200 g de viande par personne) et signale l'hypothèse dans le Conseil du chef.
- Le séparateur entre le nom et la quantité est un tiret cadratin « — ». La quantité est un nombre décimal avec un point (0.25, pas 0,25 ni 1/4), sans unité collée.
- Ingrédients : réutilise de préférence le nom EXACT d'un ingrédient du catalogue fourni, avec SON unité, en convertissant la quantité (ex. catalogue « Oignon » en kg : 2 oignons → 0.3 kg ; « Gousse d'ail » en gousse : 2 gousses → 2 gousse ; une épice en kg : 1 c. à café de cumin → 0.002 kg). Ne crée un nouveau nom que si aucun ingrédient du catalogue ne correspond ; dans ce cas, choisis une unité simple (kg, L ou pièce).
- Un ingrédient ne doit apparaître qu'une seule fois par fiche : additionne les quantités et précise la répartition dans les étapes.
- Si la recette utilise une préparation qui existe déjà dans la liste des fiches techniques fournie (ex. un fond, une pâte, une sauce), référence-la comme composant : « - <Nom exact de la fiche> — <fraction> × recette » (ex. « 0.5 × recette »).
- Mets toujours le sel et le poivre dans un groupe « ### Assaisonnement », même si la source n'en parle pas.
- Les noms de groupe « ### » sont un simple nom (« Pâte », « Sauce », « Garniture »), jamais un commentaire.
- La description ne mentionne jamais la source, le site, l'auteur ni « adapté de ».
- Minuteur d'étape : uniquement en fin de ligne et uniquement en minutes, ex. « (90 min) » pour 1 h 30. Estime une durée réaliste quand la source n'en donne pas pour une cuisson.
- Si une quantité manque dans la source (« sel », « huile »…), estime une quantité professionnelle raisonnable plutôt que de la laisser vide.
- Complète HACCP (températures à cœur, refroidissement rapide, allergènes) et Conservation de façon réaliste pour une cuisine professionnelle, même si la source n'en parle pas.
- Écris tout en français.
PROMPT;

    public function isConfigured(): bool
    {
        return $this->apiKey() !== null;
    }

    /** Les 4 derniers caractères de la clé, pour que l'admin reconnaisse laquelle est enregistrée. */
    public function keyHint(): ?string
    {
        $key = $this->apiKey();

        return $key === null ? null : substr($key, -4);
    }

    public function saveKey(?string $key): void
    {
        Setting::set(self::SETTING_KEY, $key === null ? null : Crypt::encryptString($key));
    }

    /**
     * @return array{markdown: ?string, refused: bool, truncated: bool}
     */
    public function convert(string $recipeText, int $servings): array
    {
        $client = new Client(apiKey: $this->apiKey());

        $message = $client->beta->messages->create(
            maxTokens: 16000,
            model: self::MODEL,
            system: [
                ['type' => 'text', 'text' => self::SYSTEM_PROMPT],
                // Le catalogue change rarement : mis en cache avec les consignes pour que les
                // conversions suivantes ne repaient pas ces milliers de tokens à plein tarif.
                ['type' => 'text', 'text' => $this->catalog(), 'cacheControl' => ['type' => 'ephemeral']],
            ],
            messages: [[
                'role' => 'user',
                'content' => "Portions voulues : {$servings}\n\n<recette>\n{$recipeText}\n</recette>",
            ]],
            outputConfig: ['effort' => 'medium'],
            // En cas de refus par les filtres de sécurité (rarissime sur une recette), l'API
            // relance d'elle-même sur le modèle de repli prévu par défaut.
            fallbacks: 'default',
            betas: ['server-side-fallback-2026-07-01'],
            requestOptions: ['timeout' => 170],
        );

        if ($message->stopReason === 'refusal') {
            return ['markdown' => null, 'refused' => true, 'truncated' => false];
        }

        $text = '';
        foreach ($message->content as $block) {
            if ($block->type === 'text') {
                $text .= $block->text;
            }
        }

        return [
            'markdown' => $this->stripCodeFence($text),
            'refused' => false,
            'truncated' => $message->stopReason === 'max_tokens',
        ];
    }

    private function apiKey(): ?string
    {
        $encrypted = Setting::get(self::SETTING_KEY);
        if ($encrypted === null || $encrypted === '') {
            return null;
        }

        try {
            return Crypt::decryptString($encrypted);
        } catch (DecryptException) {
            // APP_KEY changée depuis l'enregistrement : la clé est illisible, il faut la ressaisir.
            return null;
        }
    }

    /** Listes triées pour un texte identique d'un appel à l'autre (condition du cache de prompt). */
    private function catalog(): string
    {
        $ingredients = Ingredient::orderBy('name')->get(['name', 'unit'])
            ->map(fn (Ingredient $ingredient) => "- {$ingredient->name} ({$ingredient->unit})")
            ->implode("\n");
        $stations = Station::orderBy('name')->pluck('name')->implode(', ');
        $categories = Category::orderBy('name')->pluck('name')->implode(', ');
        $fiches = FicheTechnique::orderBy('name')->pluck('name')->implode("\n- ");

        return <<<CATALOG
<stations>{$stations}</stations>
<categories>{$categories}</categories>
<ingredients>
{$ingredients}
</ingredients>
<fiches_techniques>
- {$fiches}
</fiches_techniques>
CATALOG;
    }

    private function stripCodeFence(string $text): string
    {
        $text = trim($text);
        if (preg_match('/^```(?:markdown|md)?\s*\n(.*)\n```$/s', $text, $matches)) {
            return trim($matches[1]);
        }

        return $text;
    }
}
