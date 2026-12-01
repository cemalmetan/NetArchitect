<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Cihaz ve lokasyon fotoğrafları. Dosyalar public/uploads/{kullanıcı}/ altında rastgele adla
 * saklanır; adresi bilen herkes görebilir, bu yüzden gizli belge yüklemek için uygun değildir.
 */
class UploadController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            // SVG bilerek yok: içine betik gömülebilir.
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
        ]);

        $file = $request->file('image');

        // İkinci denetim: içerik gerçekten çözülebilen bir resim mi? Uzantısı .jpg yapılmış
        // betik dosyaları burada elenir.
        if (@getimagesize($file->getRealPath()) === false) {
            throw ValidationException::withMessages(['image' => __('validation.image', ['attribute' => 'image'])]);
        }

        // Uzantı istemcinin gönderdiği addan değil, dosyanın gerçek türünden üretilir.
        $path = $file->store((string) $request->user()->id, 'uploads');

        return response()->json(['url' => '/uploads/'.$path], 201);
    }

    /** Yalnızca kullanıcının kendi klasöründeki dosya silinir. */
    public function destroy(Request $request, string $file): JsonResponse
    {
        abort_unless(preg_match('/^[A-Za-z0-9]+\.[a-z0-9]+$/', $file) === 1, 404);

        $path = $request->user()->id.'/'.$file;
        abort_unless(Storage::disk('uploads')->exists($path), 404);

        Storage::disk('uploads')->delete($path);

        return response()->json(null, 204);
    }
}
