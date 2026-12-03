<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProjectController extends Controller
{
    private const EMPTY_DATA = ['vlans' => [], 'nodes' => [], 'edges' => []];

    public function index(Request $request): JsonResponse
    {
        return response()->json(
            $request->user()->projects()->orderBy('id')->get(['id', 'name', 'updated_at'])
        );
    }

    public function store(Request $request): JsonResponse
    {
        $input = $this->validated($request, nameRequired: true);

        $project = $request->user()->projects()->create([
            'name' => $input['name'],
            'data' => $input['data'] ?? self::EMPTY_DATA,
        ]);

        return response()->json($project, 201);
    }

    public function show(Request $request, int $project): JsonResponse
    {
        return response()->json($this->find($request, $project));
    }

    public function update(Request $request, int $project): JsonResponse
    {
        $model = $this->find($request, $project);
        $model->update($this->validated($request, nameRequired: false));

        return response()->json($model);
    }

    public function destroy(Request $request, int $project): JsonResponse
    {
        $this->find($request, $project)->delete();

        return response()->json(null, 204);
    }

    /** Another user's project returns 404 so its existence is not leaked. */
    private function find(Request $request, int $id): Project
    {
        return $request->user()->projects()->findOrFail($id);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, bool $nameRequired): array
    {
        return $request->validate([
            'name' => [$nameRequired ? 'required' : 'sometimes', 'string', 'max:120'],
            'data' => ['sometimes', 'array'],
            'data.vlans' => ['present_with:data', 'array'],
            'data.nodes' => ['present_with:data', 'array'],
            'data.edges' => ['present_with:data', 'array'],
            // Workflow: permanent rules and checkable migration steps.
            // Location frames and the end-device inventory in the locations.
            'data.locations' => ['sometimes', 'array', 'max:200'],
            'data.items' => ['sometimes', 'array', 'max:5000'],
            'data.rules' => ['sometimes', 'array', 'max:200'],
            'data.tasks' => ['sometimes', 'array', 'max:500'],
        ]);
    }
}
