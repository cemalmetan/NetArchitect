<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class UploadApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('uploads');
    }

    public function test_upload_requires_authentication(): void
    {
        $this->postJson('/api/uploads', ['image' => UploadedFile::fake()->image('a.jpg')])
            ->assertUnauthorized();
    }

    public function test_user_can_upload_an_image_into_their_own_folder(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user, 'api');

        $url = $this->postJson('/api/uploads', ['image' => UploadedFile::fake()->image('kabin.jpg')])
            ->assertCreated()
            ->json('url');

        $this->assertStringContainsString("/uploads/{$user->id}/", $url);
        Storage::disk('uploads')->assertExists($user->id.'/'.basename($url));
    }

    public function test_non_images_and_svg_are_rejected(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        $php = UploadedFile::fake()->createWithContent('shell.php', '<?php echo 1;');
        $this->postJson('/api/uploads', ['image' => $php])->assertUnprocessable();

        // The extension says image but the content is not.
        $fake = UploadedFile::fake()->createWithContent('shell.jpg', '<?php echo 1;');
        $this->postJson('/api/uploads', ['image' => $fake])->assertUnprocessable();

        $svg = UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->postJson('/api/uploads', ['image' => $svg])->assertUnprocessable();

        $this->assertSame([], Storage::disk('uploads')->allFiles());
    }

    public function test_user_can_delete_only_their_own_upload(): void
    {
        $owner = User::factory()->create();
        $this->actingAs($owner, 'api');
        $name = basename($this->postJson('/api/uploads', ['image' => UploadedFile::fake()->image('a.png')])->json('url'));

        $this->actingAs(User::factory()->create(), 'api');
        $this->deleteJson("/api/uploads/$name")->assertNotFound();
        Storage::disk('uploads')->assertExists($owner->id.'/'.$name);

        $this->actingAs($owner, 'api');
        $this->deleteJson("/api/uploads/$name")->assertNoContent();
        Storage::disk('uploads')->assertMissing($owner->id.'/'.$name);
    }

    public function test_delete_rejects_path_traversal(): void
    {
        $this->actingAs(User::factory()->create(), 'api');

        // An encoded slash never matches the route; a name with a double dot is rejected in the controller.
        $this->assertGreaterThanOrEqual(400, $this->deleteJson('/api/uploads/..%2F..%2F.env')->status());
        $this->deleteJson('/api/uploads/..env')->assertNotFound();
        $this->deleteJson('/api/uploads/a..b.jpg')->assertNotFound();
    }
}
