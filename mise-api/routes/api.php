<?php

use App\Http\Controllers\AllergenController;
use App\Http\Controllers\AppareilController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BarcodeController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\ChangementHuileController;
use App\Http\Controllers\ChannelController;
use App\Http\Controllers\EventController;
use App\Http\Controllers\FicheTechniqueController;
use App\Http\Controllers\FriteuseController;
use App\Http\Controllers\GroupController;
use App\Http\Controllers\IngredientCategoryController;
use App\Http\Controllers\IngredientController;
use App\Http\Controllers\LabelListController;
use App\Http\Controllers\LabelTypeController;
use App\Http\Controllers\MenuController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\MiseEnPlaceItemController;
use App\Http\Controllers\NettoyageRealisationController;
use App\Http\Controllers\NettoyageTacheController;
use App\Http\Controllers\NoteController;
use App\Http\Controllers\PictureController;
use App\Http\Controllers\PrinterController;
use App\Http\Controllers\RecipeAiController;
use App\Http\Controllers\PrintedLabelController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\ShoppingItemController;
use App\Http\Controllers\StationController;
use App\Http\Controllers\TemperatureAlertController;
use App\Http\Controllers\TemperatureReleveController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

// Publiques — la liste ne renvoie que id/name, utilisée par l'écran de connexion public
// pour proposer un sélecteur de compte plutôt que de faire taper le nom.
Route::post('auth/login', [AuthController::class, 'login']);
Route::post('auth/login-barcode', [AuthController::class, 'loginBarcode']);
Route::get('auth/users', [AuthController::class, 'publicUsers']);

// Pas de compte/token côté mise-app (l'app de bureau, voir mise-app/) — public comme les deux
// routes ci-dessus, pour la même raison. Interrogé en tâche de fond pour la notification de
// bureau en cas de dépassement de seuil, voir App\Http\Controllers\TemperatureAlertController.
Route::get('temperature-alerts/active', [TemperatureAlertController::class, 'active']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::get('auth/me', [AuthController::class, 'me']);

    // Lecture ouverte à tout utilisateur connecté (rôle user ou admin) — c'est ce que
    // consomme mise-public pour parcourir fiches/menus/ingrédients/appareils.
    Route::apiResource('categories', CategoryController::class)->only(['index', 'show']);
    Route::apiResource('stations', StationController::class)->only(['index', 'show']);
    Route::apiResource('groups', GroupController::class)->only(['index', 'show']);
    Route::apiResource('allergens', AllergenController::class)->only(['index', 'show']);
    Route::apiResource('ingredient-categories', IngredientCategoryController::class)->only(['index', 'show']);
    Route::apiResource('ingredients', IngredientController::class)->only(['index', 'show']);
    Route::apiResource('fiche-techniques', FicheTechniqueController::class)->only(['index', 'show']);
    // Imprime la fiche sur le ticket thermique (ESC/POS/TCP côté serveur) — même niveau d'accès
    // que printed-labels/print-zebra plus bas : n'importe qui de connecté peut imprimer, ce
    // n'est pas une écriture sur la fiche elle-même.
    Route::post('fiche-techniques/{fiche_technique}/print-thermal', [FicheTechniqueController::class, 'printThermal']);
    Route::apiResource('menus', MenuController::class)->only(['index', 'show']);
    Route::apiResource('appareils', AppareilController::class)->only(['index', 'show']);
    Route::apiResource('friteuses', FriteuseController::class)->only(['index', 'show'])
        ->parameters(['friteuses' => 'friteuse']);
    // Plan de nettoyage — consultation en cuisine (mise-public), édition admin plus bas.
    Route::apiResource('nettoyage-taches', NettoyageTacheController::class)->only(['index', 'show'])
        ->parameters(['nettoyage-taches' => 'nettoyage_tache']);
    // Registre du plan de nettoyage — toute la brigade peut marquer une tâche faite ; append-only
    // (pas d'update/destroy, même admin), voir NettoyageRealisationController.
    Route::apiResource('nettoyage-realisations', NettoyageRealisationController::class)->only(['index', 'store']);

    // Les relevés de température et les changements d'huile sont les seules écritures ouvertes
    // au rôle user (saisie côté public).
    // Paramètre explicite car l'inflecteur anglais de Laravel singularise "temperature-releves"
    // en "temperature-relefe" — ça ne correspond plus à `TemperatureReleve $temperatureReleve`
    // et le model binding implicite échoue silencieusement (modèle vide au lieu d'une 404/lookup).
    Route::apiResource('temperature-releves', TemperatureReleveController::class)
        ->parameters(['temperature-releves' => 'temperature_releve']);
    Route::apiResource('changements-huile', ChangementHuileController::class);

    // Historique des étiquettes imprimées (traçabilité HACCP) — écriture ouverte au rôle user
    // (chaque impression côté public s'enregistre elle-même), append-only (only index/store,
    // voir PrintedLabelController).
    Route::apiResource('printed-labels', PrintedLabelController::class)->only(['index', 'store']);
    // Imprime réellement sur la Zebra réseau (ZPL/TCP côté serveur) puis journalise en un seul
    // aller-retour — voir PrintedLabelController::printZebra. Ouvert au même rôle que store()
    // ci-dessus : n'importe qui peut imprimer une étiquette depuis mise-public.
    Route::post('printed-labels/print-zebra', [PrintedLabelController::class, 'printZebra']);

    // Types d'étiquette (OUVERT LE, PRODUIT LE, ...) — référentiel comme categories/stations plus
    // bas, lecture ouverte à tout utilisateur connecté (consommé par la page Étiquettes des deux
    // apps), écriture réservée à l'admin (groupe role:admin plus bas).
    Route::apiResource('label-types', LabelTypeController::class)->only(['index'])
        ->parameters(['label-types' => 'label_type']);

    // Imprimantes — référentiel comme label-types ci-dessus : lecture ouverte à tout utilisateur
    // connecté (c'est ce que consomme le sélecteur "imprimante de ce poste" de chaque navigateur,
    // dashboard comme public), écriture réservée à l'admin (groupe role:admin plus bas).
    Route::apiResource('printers', PrinterController::class)->only(['index']);

    // Recherche du nom d'un produit par code-barres EAN (proxy Open Food Facts) — voir
    // BarcodeController. Ouvert à tout utilisateur connecté, même niveau que label-types ci-dessus.
    Route::get('barcode/{ean}', [BarcodeController::class, 'lookup']);

    // Listes nommées et réutilisables de produits à étiqueter (ex. "Mise en place du lundi") —
    // n'importe qui peut créer/modifier une liste partagée ; seule la suppression est réservée
    // à l'admin (groupe role:admin plus bas), pour éviter qu'une liste disparaisse par erreur.
    Route::apiResource('label-lists', LabelListController::class)->only(['index', 'show', 'store', 'update'])
        ->parameters(['label-lists' => 'label_list']);

    // Chanel de discussion — lecture et écriture de messages ouvertes à tout utilisateur
    // connecté (user ou admin), seule la création/suppression de chanels et la suppression
    // de messages sont réservées à l'admin (groupe role:admin plus bas).
    Route::apiResource('channels', ChannelController::class)->only(['index']);
    Route::apiResource('messages', MessageController::class)->only(['index', 'store']);

    // Liste de courses — n'importe qui peut ajouter un article ; seul l'admin peut changer
    // son statut (à faire/fait) ou le supprimer (groupe role:admin plus bas).
    Route::apiResource('shopping-items', ShoppingItemController::class)->only(['index', 'store'])
        ->parameters(['shopping-items' => 'shopping_item']);

    // Mise en place — n'importe qui peut ajouter une tâche (rattachée à une station, un groupe ou
    // un événement — un seul des trois, voir MiseEnPlaceItemController::rules) et cocher/décocher
    // son statut (à faire/fait) depuis la case côté public ; seule la suppression est réservée à
    // l'admin (groupe role:admin plus bas).
    Route::apiResource('mise-en-place-items', MiseEnPlaceItemController::class)->only(['index', 'store', 'update'])
        ->parameters(['mise-en-place-items' => 'mise_en_place_item']);

    // Calendrier d'événements — lecture ouverte (vue calendrier côté public), écriture
    // réservée à l'admin (groupe role:admin plus bas).
    Route::apiResource('events', EventController::class)->only(['index', 'show'])
        ->parameters(['events' => 'event']);
    // Imprime une étiquette pour un événement — même niveau d'accès que
    // printed-labels/print-zebra : n'importe qui de connecté peut imprimer, ce n'est pas une
    // écriture sur l'événement lui-même.
    Route::post('events/{event}/print-label', [EventController::class, 'printLabel']);

    // Notes libres (pages/sous-pages en markdown) — CRUD complet ouvert à tout utilisateur
    // connecté (user ou admin), côté dashboard comme côté public : pas de notion de
    // propriétaire exclusif, user_id ne sert qu'à afficher l'auteur d'origine.
    Route::apiResource('notes', NoteController::class);

    // Tout le reste (édition du référentiel + gestion des utilisateurs) est réservé au dashboard/admin.
    Route::middleware('role:admin')->group(function () {
        Route::apiResource('categories', CategoryController::class)->except(['index', 'show']);
        Route::apiResource('stations', StationController::class)->except(['index', 'show']);
        Route::apiResource('groups', GroupController::class)->except(['index', 'show']);
        Route::apiResource('allergens', AllergenController::class)->except(['index', 'show']);
        Route::apiResource('ingredient-categories', IngredientCategoryController::class)->except(['index', 'show']);
        Route::apiResource('ingredients', IngredientController::class)->except(['index', 'show']);
        Route::apiResource('fiche-techniques', FicheTechniqueController::class)->except(['index', 'show']);
        Route::apiResource('menus', MenuController::class)->except(['index', 'show']);
        Route::apiResource('appareils', AppareilController::class)->except(['index', 'show']);
        Route::apiResource('friteuses', FriteuseController::class)->except(['index', 'show'])
            ->parameters(['friteuses' => 'friteuse']);
        Route::apiResource('nettoyage-taches', NettoyageTacheController::class)->except(['index', 'show'])
            ->parameters(['nettoyage-taches' => 'nettoyage_tache']);
        Route::apiResource('pictures', PictureController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::apiResource('users', UserController::class)->only(['index', 'store', 'update', 'destroy']);
        Route::post('users/{user}/generate-barcode', [UserController::class, 'generateBarcode']);
        Route::post('users/{user}/print-barcode', [UserController::class, 'printBarcode']);
        Route::apiResource('channels', ChannelController::class)->only(['store', 'destroy']);
        Route::apiResource('messages', MessageController::class)->only(['destroy']);
        Route::apiResource('shopping-items', ShoppingItemController::class)->only(['update', 'destroy'])
            ->parameters(['shopping-items' => 'shopping_item']);
        Route::apiResource('mise-en-place-items', MiseEnPlaceItemController::class)->only(['destroy'])
            ->parameters(['mise-en-place-items' => 'mise_en_place_item']);
        Route::apiResource('events', EventController::class)->only(['store', 'update', 'destroy'])
            ->parameters(['events' => 'event']);
        // Génère les tâches de mise en place d'un événement depuis ses plats (pax par fiche).
        Route::post('events/{event}/mise-en-place', [EventController::class, 'generateMiseEnPlace']);
        Route::apiResource('label-lists', LabelListController::class)->only(['destroy'])
            ->parameters(['label-lists' => 'label_list']);
        Route::apiResource('label-types', LabelTypeController::class)->except(['index'])
            ->parameters(['label-types' => 'label_type']);
        Route::apiResource('printers', PrinterController::class)->except(['index']);

        // Config globale de l'app — dashboard uniquement, mise-public n'y a jamais accès
        // directement (voir PrintedLabelController::printZebra).
        Route::get('settings', [SettingController::class, 'index']);
        Route::put('settings/{key}', [SettingController::class, 'update']);

        // Conversion d'une recette copiée en fiche technique via l'API Claude (onglet « Copier une
        // recette » de l'import). La clé a ses propres routes pour ne jamais sortir par /settings.
        Route::get('recipe-ai/status', [RecipeAiController::class, 'status']);
        Route::put('recipe-ai/key', [RecipeAiController::class, 'updateKey']);
        Route::post('recipe-ai/convert', [RecipeAiController::class, 'convert']);
    });
});
