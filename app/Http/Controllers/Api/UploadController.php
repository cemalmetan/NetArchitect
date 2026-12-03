<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Device and location photos. Files are stored under public/uploads/{user}/ with a random name;
 * anyone who knows the address can view them, so it is not suitable for confidential documents.
 */
class UploadController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            // SVG is deliberately excluded: scripts can be embedded in it.
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
        ]);

        $file = $request->file('image');

        // Second check: is the content really a decodable image? Script files renamed to .jpg
        // are rejected here.
        if (@getimagesize($file->getRealPath()) === false) {
            throw ValidationException::withMessages(['image' => __('validation.image', ['attribute' => 'image'])]);
        }

        // The extension comes from the file's real type, not from the name the client sent.
        $path = $file->store((string) $request->user()->id, 'uploads');

        return response()->json(['url' => '/uploads/'.$path], 201);
    }

    /** Only a file in the user's own folder can be deleted. */
    public function destroy(Request $request, string $file): JsonResponse
    {
        abort_unless(preg_match('/^[A-Za-z0-9]+\.[a-z0-9]+$/', $file) === 1, 404);

        $path = $request->user()->id.'/'.$file;
        abort_unless(Storage::disk('uploads')->exists($path), 404);

        Storage::disk('uploads')->delete($path);

        return response()->json(null, 204);
    }
}
