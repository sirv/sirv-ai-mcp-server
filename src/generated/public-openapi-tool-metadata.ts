// AUTO-GENERATED - DO NOT EDIT
// Generated from src/lib/api/public-openapi-spec.ts
// Run 'npm run api:openapi' to regenerate.

export type PublicOpenApiToolName = "sirv_cdn_search_files" | "sirv_cdn_get_file_metadata" | "sirv_cdn_manage_file" | "sirv_cdn_manage_folder" | "sirv_cdn_upload_from_url" | "sirv_cdn_update_file_metadata" | "sirv_list_assets" | "sirv_get_asset" | "sirv_update_asset" | "sirv_delete_asset" | "sirv_bulk_edit_assets" | "sirv_import_asset_from_url" | "sirv_list_products" | "sirv_create_product" | "sirv_get_product" | "sirv_update_product" | "sirv_delete_product" | "sirv_link_assets_to_product" | "sirv_bulk_edit_products" | "sirv_remove_background" | "sirv_upscale_image" | "sirv_generate_image" | "sirv_edit_image" | "sirv_translate_image_text" | "sirv_replace_background" | "sirv_remove_object" | "sirv_generate_alt_text" | "sirv_generate_depth_map" | "sirv_place_product_in_scene" | "sirv_try_on_garment" | "sirv_generate_3d_model" | "sirv_optimize_glb" | "sirv_generate_video" | "sirv_upscale_video";

export type PublicOpenApiToolMetadata = {
  readonly description: string;
  readonly method: string;
  readonly operationId: string;
  readonly path: string;
  readonly title: string;
};

export const PUBLIC_OPENAPI_TOOL_METADATA = {
  "sirv_cdn_search_files": {
    "title": "Search Sirv Files",
    "description": "Search the files in the Sirv account connected to the workspace, with Sirv search syntax in `query`, such as basename:boot or a folder or tag name.\n\nUse it to find a Sirv file path. Do not use it for Studio library assets: use sirv_list_assets. To list one folder, use sirv_cdn_manage_folder.\n\nInputs: `query` is required. `sort_field` and `sort_order` work only together. Page with `from` (default 0) and `size` (default 100).\n\nRead-only. Returns the matching files with their paths and details.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvSearch",
    "path": "/api/zapier/sirv/search"
  },
  "sirv_cdn_get_file_metadata": {
    "title": "Get Sirv File Metadata",
    "description": "Read the metadata of one file in the Sirv account connected to the workspace: title, description, tags and product fields, with file details such as the size.\n\nUse it to see the current values before sirv_cdn_update_file_metadata. Do not use it for Studio library assets: use sirv_get_asset. To find a file's path, use sirv_cdn_search_files.\n\nInputs: `file_path`, the file's full path, such as /products/hero.jpg, and `orgId` for another workspace's Sirv account.\n\nRead-only. Returns file_path, file_info (such as size and content type) and metadata. A path that does not exist returns a not-found error.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvGetMetadata",
    "path": "/api/zapier/sirv/get-metadata"
  },
  "sirv_cdn_manage_file": {
    "title": "Rename, Copy, or Delete a Sirv File",
    "description": "Rename, copy or delete one file in the connected Sirv account. Rename and copy need `target_path`. Delete removes the file from the Sirv account: ask the user first.\n\nThese are files in the Sirv account connected to the workspace, not Studio library assets. For a library asset, use sirv_delete_asset or sirv_bulk_edit_assets.\n\nStudio queues the change and Sirv applies it in the background, a few seconds later. Returns the queued change.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvFile",
    "path": "/api/zapier/sirv/file"
  },
  "sirv_cdn_manage_folder": {
    "title": "Create or List a Sirv Folder",
    "description": "Create a folder, or list the contents of a folder, in the Sirv account connected to the workspace. `action` picks create or list.\n\nUse list to browse Sirv paths, and create before you upload into a new folder. Do not use it for Studio library folders: use sirv_list_assets with folderId. To find files by name or tag in any folder, use sirv_cdn_search_files.\n\nInputs: `folder_path` is the full path, such as /products. `continuation` works with list only: pass the cursor from the page before.\n\ncreate is queued, and Sirv makes the folder in the background; the answer does not say whether the folder existed already. list answers at once with contents (each item's filename, basename, dirname, contentType, size, mtime and isDirectory), total for this page, and continuation, which is null on the last page. A folder that does not exist returns FOLDER_NOT_FOUND.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvFolder",
    "path": "/api/zapier/sirv/folder"
  },
  "sirv_cdn_upload_from_url": {
    "title": "Upload to Sirv from URL",
    "description": "Copy a file from a public URL into the connected Sirv account. Give `folder` (default /ai-tools) and `filename`, or the full `target_path`. A file already at that path is overwritten.\n\nUse it to publish an AI result on Sirv. To keep it in the Studio library instead, use sirv_import_asset_from_url.\n\nReturns the Sirv URL and path of the file.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvUpload",
    "path": "/api/zapier/sirv/upload"
  },
  "sirv_cdn_update_file_metadata": {
    "title": "Update Sirv File Metadata",
    "description": "Change the metadata of one file in the connected Sirv account, at `file_path`. Send any of `title`, `description`, `product`, `add_tags` and `remove_tags`. The fields you leave out stay as they are.\n\n`title`, `description` and the `product` fields take the new values. Sirv uses the description as the image's alt text. `add_tags` adds tags and keeps the others. `remove_tags` removes only the tags you name.\n\nThese are files in the Sirv account connected to the workspace, not Studio library assets. For a library asset, use sirv_update_asset. To rename, copy or delete the file, use sirv_cdn_manage_file. Read the current values first with sirv_cdn_get_file_metadata; Studio keeps no copy of the old title or description.\n\nStudio queues the change and Sirv applies it in the background, so a read straight after can still show the old values. Returns the queued change.\n\nCredits: free.",
    "method": "POST",
    "operationId": "zapierSirvMetadata",
    "path": "/api/zapier/sirv/metadata"
  },
  "sirv_list_assets": {
    "title": "List Assets",
    "description": "List or search the assets in the Studio library. Two modes:\n- Without `q`: list assets, filtered by `search` (file name), `folderId`, `tags`, `productId` and `favorite`, and sorted by `sortBy`. Each row has the asset URL.\n- With `q`: ranked search over file names, tags, linked products, alt text and metadata, filtered by `mimeType`, `sourceTool` and `favorite`. Rows have no URL: get it with sirv_get_asset.\n\nUse it to find an asset id or URL for the AI tools. These are Studio library assets: for files in the connected Sirv account, use sirv_cdn_search_files. For images that look alike, use sirv_find_similar_assets.\n\nRead-only. Returns asset ids, file names and types, and the total, with the offset for the next page.\n\nCredits: free.",
    "method": "GET",
    "operationId": "listAssets",
    "path": "/api/assets"
  },
  "sirv_get_asset": {
    "title": "Get Asset",
    "description": "Get one library asset by id: its URL, file name, type, size, alt text, tags, favourite flag and custom metadata fields. Set `includeTemplate` to add the metadata template that the asset uses (one more request).\n\nUse it to get an asset's URL before an AI tool, or to read its metadata before sirv_update_asset. Find the id with sirv_list_assets.\n\nRead-only.\n\nCredits: free.",
    "method": "GET",
    "operationId": "getAsset",
    "path": "/api/assets/{id}"
  },
  "sirv_update_asset": {
    "title": "Update Asset",
    "description": "Change one library asset: its file name, alt text or favourite flag, and its custom metadata fields. Send only what changes.\n\n`metadata` merges into the asset's fields: the fields you leave out stay. `templateId` applies a metadata template, and null removes it.\n\nUse it for one asset. To favourite, tag, move, copy, delete or restore many assets, use sirv_bulk_edit_assets. To write alt text with AI, use sirv_generate_alt_text.\n\nIt overwrites the values you send. Returns the updated asset, or its metadata when you changed only metadata.\n\nCredits: free.",
    "method": "PATCH",
    "operationId": "updateAsset",
    "path": "/api/assets/{id}"
  },
  "sirv_delete_asset": {
    "title": "Delete Asset",
    "description": "Move one library asset to the trash (soft delete). It can be restored: in Studio, or with sirv_bulk_edit_assets and the restore operation.\n\nUse it for one asset. Do not use it for many assets (use sirv_bulk_edit_assets) or for a file in the connected Sirv account (use sirv_cdn_manage_file).\n\nInput: `id`, the asset id from sirv_list_assets.\n\nReturns the asset id.\n\nCredits: free.",
    "method": "DELETE",
    "operationId": "deleteAsset",
    "path": "/api/assets/{id}"
  },
  "sirv_bulk_edit_assets": {
    "title": "Bulk Edit Assets",
    "description": "Make one change to up to 500 library assets in one call. `operation` picks the change:\n- favorite, unfavorite: set or clear the favourite flag.\n- addTags, removeTags: add or remove the tags in `tagIds`. These are tag ids, not tag names.\n- moveToFolder: move the assets to `folderId`, or to the top level when it is null.\n- copyToFolder: copy the assets to `folderId`. The originals stay where they are.\n- delete: move the assets to the trash (soft delete).\n- restore: bring assets back from the trash.\n\nUse it for several assets. To change one asset's file name, alt text or metadata, use sirv_update_asset.\n\nAssets that you may not change are skipped and listed in `denied`. Returns how many assets changed, and the new assets of a copy.\n\nCredits: free.",
    "method": "POST",
    "operationId": "bulkAssetOperation",
    "path": "/api/assets/bulk"
  },
  "sirv_import_asset_from_url": {
    "title": "Import Asset from URL",
    "description": "Download a file from a public URL and add it to the Studio library as a new asset.\n\nUse it to keep an AI result or an outside image in the library. Do not use it to put the file in the connected Sirv account: use sirv_cdn_upload_from_url.\n\nInputs: `url` and `filename` (with its extension, such as boot.jpg) are required. `fileSize` in bytes is optional, and `orgId` picks another workspace.\n\nA source that fails returns an error code: IMPORT_URL_BLOCKED for a private, non-HTTP or credentialled URL, IMPORT_UNSUPPORTED_TYPE for a file that is not an image or media, and IMPORT_SOURCE_UNAVAILABLE when the source answers with an error. Returns the new asset with its id and URL.\n\nCredits: free.",
    "method": "POST",
    "operationId": "importAssetUrl",
    "path": "/api/assets/import-url"
  },
  "sirv_list_products": {
    "title": "List Products",
    "description": "List or search the products in the Studio catalogue (PIM). Three modes:\n- Default: list products, filtered by `search` (name or SKU), `status` and `externalSource`, and sorted by `sortBy`.\n- With `q`: ranked search over product names, SKUs and other product text, best match first. Only `limit` and `offset` apply.\n- With `includeAssets`: list products with their linked assets and asset counts, filtered by `search` and `hideEmpty`. `sortBy` can be assetCount.\n\nUse it to find a product id. For one product's full details, use sirv_get_product.\n\nRead-only. Returns product ids, names, SKUs and status, and the total with the offset for the next page.\n\nCredits: free.",
    "method": "GET",
    "operationId": "listProducts",
    "path": "/api/products"
  },
  "sirv_create_product": {
    "title": "Create Product",
    "description": "Create one product in the Studio catalogue (PIM).\n\nUse it for a product that is not in a connected store yet. Do not use it for a Shopify store's products: sirv_sync_shopify_products imports them. To add images next, use sirv_link_assets_to_product.\n\nInputs: `sku` and `name` are required. `status` defaults to active. `externalId`, `externalSource` and `externalUrl` record where the product comes from.\n\nReturns the new product with its id.\n\nCredits: free.",
    "method": "POST",
    "operationId": "createProduct",
    "path": "/api/products"
  },
  "sirv_get_product": {
    "title": "Get Product",
    "description": "Get one product by id: its catalogue fields (name, SKU, status, description, brand, category, type, tags and source), its linked assets in order with their URLs, and its variants.\n\nUse it after sirv_list_products finds the id. Do not use it to search: use sirv_list_products with q. To change the product, use sirv_update_product.\n\nInputs: `id`, the product id, and `orgId` for a product in another workspace. An unknown id returns a not-found error. Read-only.\n\nCredits: free.",
    "method": "GET",
    "operationId": "getProduct",
    "path": "/api/products/{id}"
  },
  "sirv_update_product": {
    "title": "Update Product",
    "description": "Change the fields of one product. Send only the fields that change: the fields you leave out stay as they are.\n\nSend null to clear `description`, `brand`, `productCategory` or `productType`. `tags` replaces the whole tag list.\n\nUse it for one product. To change the status, brand, category, description or tags of many products, use sirv_bulk_edit_products. To link images, use sirv_link_assets_to_product.\n\nIt overwrites the values you send. For a product linked to Shopify, Studio also sends the synced fields to the store in the background when your role may publish to Shopify. Returns the updated product.\n\nCredits: free.",
    "method": "PATCH",
    "operationId": "updateProduct",
    "path": "/api/products/{id}"
  },
  "sirv_delete_product": {
    "title": "Delete Product",
    "description": "Delete one product from the Studio catalogue. Products have no trash, so this cannot be undone: ask the user first.\n\nThe library assets linked to it stay in the library. To delete up to 25 products in one call, use sirv_bulk_edit_products.\n\nReturns the product id.\n\nCredits: free.",
    "method": "DELETE",
    "operationId": "deleteProduct",
    "path": "/api/products/{id}"
  },
  "sirv_link_assets_to_product": {
    "title": "Link Assets to Product",
    "description": "Link up to 100 library assets to one product, with an optional `role`: main, gallery, lifestyle, detail or swatch.\n\nUse it to add images to one product. Do not use it to publish to a store: use sirv_push_image_to_shopify. To link the same assets to many products, use sirv_bulk_edit_products with linkAssets.\n\nInputs: `productId` and `assetIds` are required. Without `role`, the assets get no role.\n\nReturns how many assets it linked.\n\nCredits: free.",
    "method": "POST",
    "operationId": "linkAssetsToProduct",
    "path": "/api/products/{id}/assets"
  },
  "sirv_bulk_edit_products": {
    "title": "Bulk Edit Products",
    "description": "Make one change to many products in one call. `action` picks the change:\n- updateStatus: set `status` on every product in `productIds`.\n- updateFields: set `fields` (brand, productCategory, description, status, tags) on every product. With `tagMode` merge the tags are added; with replace they take the place of the old tags.\n- linkAssets: link `assetIds` to every product, with an optional `role`. A main role takes one asset.\n- delete: delete up to 25 products. Products have no trash, so this cannot be undone: ask the user first.\n\nUse it for several products. For one product, use sirv_update_product or sirv_delete_product.\n\nFor products linked to Shopify, Studio also sends status and field changes to the store in the background when your role may publish to Shopify. Products that you may not change are skipped and listed in `denied`. Returns how many products changed.\n\nCredits: free.",
    "method": "POST",
    "operationId": "bulkProductAction",
    "path": "/api/products/bulk"
  },
  "sirv_remove_background": {
    "title": "Remove Background",
    "description": "Remove the background from one image and return a PNG with a transparent background.\n\nUse it for product cut-outs. Do not use it to put the subject on a new background: sirv_replace_background does that in one step.\n\nInputs: `image_url` is required. `provider` picks the service (default birefnet). `model` and `operating_resolution` tune birefnet only; bria and pixelcut ignore them.\n\nStudio also saves the result in the library as a new asset. The source image does not change. Returns result_url, the URL of the PNG.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "removeBackground",
    "path": "/api/tools/remove-background"
  },
  "sirv_upscale_image": {
    "title": "Upscale Image",
    "description": "Make one image 2, 3 or 4 times larger with an AI upscaler.\n\nUse it for small or soft product photos. Do not use it for a video (use sirv_upscale_video) or to change what the image shows (use sirv_edit_image).\n\nInputs: `image_url` is required. `scale` defaults to 2 and `model` to esrgan. `prompt` and `creativity` work with the clarity model only.\n\nStudio also saves the result in the library as a new asset. The source image does not change. Returns result_url.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "upscaleImage",
    "path": "/api/tools/upscale"
  },
  "sirv_generate_image": {
    "title": "Generate Image",
    "description": "Generate 1 to 4 new images from a text prompt.\n\nUse it when there is no source image. Do not use it to change an existing image (use sirv_edit_image) or to put a real product into a scene (use sirv_place_product_in_scene).\n\nInputs: `prompt` is required. `model` defaults to nano-banana-2-lite, `aspect_ratio` to 1:1 and `num_images` to 1.\n\nReturns result_urls, one URL for each image.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "generateImage",
    "path": "/api/tools/generate"
  },
  "sirv_edit_image": {
    "title": "Edit Image",
    "description": "Change one image with a text prompt, for example its colour, style or setting.\n\nUse it for free-form edits. For a new background, use sirv_replace_background. To remove or fill a masked area, use sirv_remove_object. To translate the text in an image, use sirv_translate_image_text.\n\nInputs: `image_url` and `prompt` are required. `strength`, 0 to 1 (default 0.75), sets how far the result may move from the source. `model` defaults to nano-banana-lite-edit.\n\nThe source image does not change. Returns result_url, the edited image.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "imageToImage",
    "path": "/api/tools/image-to-image"
  },
  "sirv_translate_image_text": {
    "title": "Translate Image Text",
    "description": "Translate the visible text in one image into another language. The layout, type style and the rest of the image stay the same.\n\nUse it for packaging, banners and infographics. Do not use it for plain text that is not in an image: translate that yourself. For other changes to the image, use sirv_edit_image.\n\nInputs: `image_url` and `target_language` (a code or a name, such as es or Spanish) are required. `source_language` is optional. `model` defaults to nano-banana-lite-edit.\n\nThe source image does not change. Returns result_url, the translated image.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "translateImageText",
    "path": "/api/tools/image-translation"
  },
  "sirv_replace_background": {
    "title": "Replace Background",
    "description": "Replace the background of one image and keep its subject. Describe the new background in `prompt`, or give a style image in `ref_image_url`.\n\nUse it for a new backdrop. For a lifestyle scene with control over where the product sits, use sirv_place_product_in_scene. For a transparent background, use sirv_remove_background.\n\nThe default model keeps the product's own pixels. The source image does not change. Returns the result URL.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "replaceBackground",
    "path": "/api/tools/background-replace"
  },
  "sirv_remove_object": {
    "title": "Remove or Fill Masked Area",
    "description": "Remove what a mask covers in one image, or fill that area from `prompt`. White areas in the mask image at `mask_url` mark what to change.\n\nUse it to remove a logo, a person, a reflection or dust. For an edit without a mask, use sirv_edit_image.\n\nThe source image does not change. Returns the result URL.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "removeObjects",
    "path": "/api/tools/object-removal"
  },
  "sirv_generate_alt_text": {
    "title": "Generate Alt Text",
    "description": "Write alt text for one image with AI. Give exactly one of `image_url` or `asset_id`.\n\nWith `image_url`, the tool returns the text and saves nothing. With `asset_id`, it writes the text for that library asset and saves it on the asset, in place of its old alt text.\n\nThe text follows the workspace's language and brand settings. To save alt text that you wrote yourself, use sirv_update_asset. Returns the alt text.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "generateAltText",
    "path": "/api/tools/alt-text"
  },
  "sirv_generate_depth_map": {
    "title": "Generate Depth Map",
    "description": "Make a greyscale depth map from one image. Lighter areas are closer and darker areas are farther away.\n\nUse it for parallax, relighting or 3D effects. Do not use it to make a 3D model (use sirv_generate_3d_model) or to edit the image (use sirv_edit_image).\n\nInput: `image_url`, the public URL of one image. It is the only input. The same image gives the same depth map.\n\nStudio also saves the depth map in the library as a new asset. Returns result_url.\n\nCredits: free.",
    "method": "POST",
    "operationId": "generateDepthMap",
    "path": "/api/tools/depth-map"
  },
  "sirv_place_product_in_scene": {
    "title": "Place Product in Scene",
    "description": "Place the product from one image into a new lifestyle scene. Describe the scene in `scene_description`, or give a style image in `ref_image_url`. Makes 1 to 4 variations.\n\nUse it for marketing and listing photos. For a simple backdrop, use sirv_replace_background. To show clothing on a person, use sirv_try_on_garment.\n\nThe default model keeps the product's own pixels. The source image does not change. Returns the result URLs.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "createProductLifestyle",
    "path": "/api/tools/product-lifestyle"
  },
  "sirv_try_on_garment": {
    "title": "Virtual Try-On",
    "description": "Show the garment from one image on the person in another image.\n\nUse it for clothing listings. Do not use it for products that are not worn (use sirv_place_product_in_scene) or to change the person or the scene (use sirv_edit_image).\n\nInputs: both are required: `person_image_url`, a photo of the person or model, and `garment_image_url`, a photo of the garment.\n\nNeither source image changes. Returns result_url, the try-on image.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "virtualTryOn",
    "path": "/api/tools/virtual-try-on"
  },
  "sirv_generate_3d_model": {
    "title": "Generate 3D Model",
    "description": "Make a 3D model from one product photo in `image_url`.\n\nUse it for 3D viewers and AR. Do not use it to make an existing GLB file smaller (use sirv_optimize_glb) or for a depth image only (use sirv_generate_depth_map).\n\nInputs: `model` defaults to meshy. `topology` and `target_polycount` (default 30000) work with meshy and meshy-multi. `enable_pbr` works with meshy, meshy-multi and hunyuan3d. The other models ignore them.\n\nReturns model_url (the main file), the other formats by file type, and a thumbnail URL. The request can take up to 20 minutes: keep the connection open for that long.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "imageTo3d",
    "path": "/api/tools/image-to-3d"
  },
  "sirv_optimize_glb": {
    "title": "Optimize GLB Model",
    "description": "Make a binary .glb 3D model of up to 100 MB smaller: mesh clean-up, Draco compression, and optional simplification and texture compression.\n\nUse it after sirv_generate_3d_model, or for any GLB file that must load faster. Do not use it to make a model from a photo: use sirv_generate_3d_model.\n\nInputs: only `glb_url` is required. The clean-up and compression switches default to on. `simplify_ratio` 1 (the default) keeps the whole mesh; a lower value removes detail. `texture_format` and `texture_size` default to null, which keeps the textures as they are.\n\nThe source file does not change. Returns optimized_url, the size before and after in bytes, the reduction in per cent, and the vertex and triangle counts.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "optimizeGlb",
    "path": "/api/tools/glb-optimize"
  },
  "sirv_generate_video": {
    "title": "Generate Video",
    "description": "Make a video from a prompt and images. Pick `model` by the input you have:\n- gemini-omni-flash (default): a first frame in `image_url`. 3 to 15 seconds (default 8); 360p, 720p, 1080p or 4k.\n- gemini-omni-flash-ref: 1 to 10 reference images in `image_urls`. The same lengths and resolutions.\n- ltx: `image_url`. 6, 8 or 10 seconds; 1080p (default), 1440p or 2160p.\n- kling: `image_url`. 5 or 10 seconds.\n- h3-max: `image_url`, or the prompt alone. 5, 10 or 15 seconds; 480P or 768P (default).\n`duration` is the length in seconds as text; a length that the model does not offer returns an error. `generate_audio` adds sound with ltx and kling. The retired veo31 and veo31ref ids run on the gemini models.\n\nDo not use it to make an existing video sharper: use sirv_upscale_video. Returns video_url. The request can take up to 10 minutes: keep the connection open for that long.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "generateVideo",
    "path": "/api/tools/video-generation"
  },
  "sirv_upscale_video": {
    "title": "Upscale Video",
    "description": "Make one video 2 or 4 times larger with SeedVR or Topaz. Give the source size and length in `source_width`, `source_height` and `source_duration_seconds`. Studio measures the source video itself and prices the request from it.\n\nUse it for video only. For an image, use sirv_upscale_image.\n\nStudio also saves the result in the library as a new asset. Returns the video URL. The request can take up to 20 minutes: keep the connection open for that long.\n\nCredits: spends workspace credits. The cost depends on the model and options.",
    "method": "POST",
    "operationId": "upscaleVideo",
    "path": "/api/tools/video-upscale"
  }
} as const satisfies Record<PublicOpenApiToolName, PublicOpenApiToolMetadata>;
