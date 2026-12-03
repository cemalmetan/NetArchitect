<?php

namespace Tests\Feature;

use Tests\TestCase;

class AppShellTest extends TestCase
{
    public function test_health_endpoint_responds(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_any_page_url_serves_the_app_shell(): void
    {
        // Testte derlenmiş dosyalar olmayabilir; @vite yönergesini devre dışı bırak.
        $this->withoutVite();

        $this->get('/')->assertOk()->assertSee('id="root"', escape: false);
        $this->get('/herhangi/bir/sayfa')->assertOk()->assertSee('id="root"', escape: false);
    }

    public function test_unknown_api_routes_do_not_fall_through_to_the_app_shell(): void
    {
        $this->getJson('/api/does-not-exist')->assertNotFound();
    }
}
