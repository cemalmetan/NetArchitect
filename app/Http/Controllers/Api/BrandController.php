<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Markalar: herkes listeler; ekleme, logo / web adresi değiştirme ve silme yalnızca yöneticide. */
class BrandController extends Controller
{
    private const COLUMNS = ['id', 'name', 'logo', 'website'];

    public function index(): JsonResponse
    {
        return response()->json(Brand::orderBy('name')->get(self::COLUMNS));
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);
        $brand = Brand::create($this->validated($request));

        return response()->json($brand->only(self::COLUMNS), 201);
    }

    public function update(Request $request, Brand $brand): JsonResponse
    {
        $this->authorizeAdmin($request);
        $brand->update($this->validated($request, $brand));

        return response()->json($brand->only(self::COLUMNS));
    }

    public function destroy(Request $request, Brand $brand): JsonResponse
    {
        $this->authorizeAdmin($request);
        $brand->delete();

        return response()->json(null, 204);
    }

    private function authorizeAdmin(Request $request): void
    {
        abort_unless($request->user()->is_admin, 403, 'Markaları yalnızca yönetici değiştirebilir.');
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Brand $brand = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:80', Rule::unique('brands', 'name')->ignore($brand?->id)],
            // Yalnızca bu uygulamaya yüklenmiş resimler (bkz. UploadController) ya da uygulamayla
            // gelen hazır marka logoları (public/images/brands).
            'logo' => ['nullable', 'string', 'max:300', 'regex:#^(/uploads/\d+/[A-Za-z0-9]+\.[a-z0-9]+|/images/brands/[a-z0-9-]+\.(png|svg))$#'],
            'website' => ['nullable', 'url:http,https', 'max:300'],
        ]);
    }
}
