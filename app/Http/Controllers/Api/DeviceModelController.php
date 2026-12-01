<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DeviceModel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DeviceModelController extends Controller
{
    /** Ortak katalog ile kullanıcının kendi modelleri. */
    public function index(Request $request): JsonResponse
    {
        return response()->json(
            DeviceModel::whereNull('user_id')
                ->orWhere('user_id', $request->user()->id)
                ->orderBy('vendor')->orderBy('model')
                ->get(['id', 'user_id', 'kind', 'vendor', 'model', 'ports'])
        );
    }

    public function store(Request $request): JsonResponse
    {
        $input = $request->validate([
            'kind' => ['required', Rule::in(DeviceModel::KINDS)],
            'vendor' => ['required', 'string', 'max:80'],
            'model' => ['required', 'string', 'max:120'],
            'ports' => ['required', 'array', 'min:1', 'max:20'],
            'ports.*.prefix' => ['present', 'nullable', 'string', 'max:12'],
            'ports.*.count' => ['required', 'integer', 'min:1', 'max:96'],
            'ports.*.kind' => ['required', Rule::in(DeviceModel::PORT_KINDS)],
            'ports.*.start' => ['sometimes', 'integer', 'min:0', 'max:999'],
        ]);

        $model = new DeviceModel($input);
        $model->user_id = $request->user()->id;
        $model->save();

        return response()->json($model, 201);
    }

    /** Yalnızca kullanıcının kendi modeli silinebilir; ortak katalog kayıtları 404 döner. */
    public function destroy(Request $request, int $deviceModel): JsonResponse
    {
        DeviceModel::where('user_id', $request->user()->id)->findOrFail($deviceModel)->delete();

        return response()->json(null, 204);
    }
}
