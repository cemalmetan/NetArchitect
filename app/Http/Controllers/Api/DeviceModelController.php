<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeviceModel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Ürün kataloğu.
 * - Ana liste (user_id boş): herkes görür; yalnızca yönetici ekler, düzenler, siler.
 * - Kullanıcı ürünleri: her kullanıcı kendi ürünlerini ekler; yalnızca kendisi görür ve düzenler.
 */
class DeviceModelController extends Controller
{
    private const COLUMNS = ['id', 'user_id', 'kind', 'vendor', 'model', 'description', 'ports', 'poe_budget', 'datasheet_url', 'image'];

    public function index(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        return response()->json(
            DeviceModel::where(fn ($q) => $q->whereNull('user_id')->orWhere('user_id', $userId))
                ->orderBy('kind')->orderBy('vendor')->orderBy('model')
                ->get(self::COLUMNS)
        );
    }

    public function store(Request $request): JsonResponse
    {
        $input = $this->validated($request);
        $shared = $request->boolean('shared');
        abort_if($shared && ! $request->user()->is_admin, 403, 'Ana listeye yalnızca yönetici ekleyebilir.');

        $model = new DeviceModel($input);
        $model->user_id = $shared ? null : $request->user()->id;
        $model->save();

        return response()->json($model->only(self::COLUMNS), 201);
    }

    public function update(Request $request, int $deviceModel): JsonResponse
    {
        $model = $this->editable($request, $deviceModel);
        $model->update($this->validated($request));

        return response()->json($model->only(self::COLUMNS));
    }

    public function destroy(Request $request, int $deviceModel): JsonResponse
    {
        $this->editable($request, $deviceModel)->delete();

        return response()->json(null, 204);
    }

    /**
     * Kullanıcının değiştirebileceği ürün: kendi ürünü ya da (yönetici ise) ana liste ürünü.
     * Başkasının ürünü 404 döner, varlığı sızdırılmaz; ana liste ürünü yönetici olmayana 403.
     */
    private function editable(Request $request, int $id): DeviceModel
    {
        $user = $request->user();
        $model = DeviceModel::where(fn ($q) => $q->whereNull('user_id')->orWhere('user_id', $user->id))
            ->findOrFail($id);
        abort_if($model->user_id === null && ! $user->is_admin, 403, 'Ana listeyi yalnızca yönetici değiştirebilir.');

        return $model;
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kind' => ['required', Rule::in(DeviceModel::KINDS)],
            'vendor' => ['required', 'string', 'max:80'],
            'model' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
            'ports' => ['required', 'array', 'min:1', 'max:20'],
            'ports.*.prefix' => ['present', 'nullable', 'string', 'max:12'],
            'ports.*.count' => ['required', 'integer', 'min:1', 'max:96'],
            'ports.*.kind' => ['required', Rule::in(DeviceModel::PORT_KINDS)],
            'ports.*.start' => ['sometimes', 'integer', 'min:0', 'max:999'],
            'ports.*.speed' => ['sometimes', 'nullable', Rule::in(DeviceModel::PORT_SPEEDS)],
            'ports.*.poe' => ['sometimes', 'boolean'],
            'poe_budget' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'datasheet_url' => ['nullable', 'url:http,https', 'max:500'],
            // Yalnızca bu uygulamaya yüklenmiş resimler (bkz. UploadController).
            'image' => ['nullable', 'string', 'max:300', 'regex:#^/uploads/\d+/[A-Za-z0-9]+\.[a-z0-9]+$#'],
        ]);
    }
}
