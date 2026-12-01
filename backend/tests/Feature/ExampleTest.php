<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_health_endpoint_responds(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_unknown_api_routes_do_not_fall_through_to_the_spa(): void
    {
        $this->getJson('/api/does-not-exist')->assertNotFound();
    }
}
