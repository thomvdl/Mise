FROM php:8.4-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends libzip-dev unzip git libpng-dev \
    && docker-php-ext-install pdo_mysql zip bcmath gd \
    && a2enmod rewrite \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Limites d'envoi PHP (2 Mo / 8 Mo par défaut) alignées sur la validation des photos
# (PictureController, 10 Mo par fichier) et le client_max_body_size du nginx du dashboard.
RUN printf 'upload_max_filesize=10M\npost_max_size=25M\n' > /usr/local/etc/php/conf.d/uploads.ini

# Laravel's public/ is the real docroot, not the repo root — the API and any storage:link'd
# uploads live under it, everything else (app/, .env, storage/) must stay unreachable directly.
RUN sed -ri -e 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/*.conf \
    && sed -ri -e 's!/var/www/!/var/www/html/public!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf

WORKDIR /var/www/html

# Dependencies installed from the lockfile before the app code is copied, so this layer only
# rebuilds when composer.json/composer.lock actually change.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist

COPY . .
RUN composer dump-autoload --optimize --no-dev \
    && chown -R www-data:www-data storage bootstrap/cache

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 80
ENTRYPOINT ["entrypoint.sh"]
CMD ["apache2-foreground"]
