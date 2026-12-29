# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Inventory Management System Church Assets.

## Project Title IASD Vinto Central - Inventario
- mostrar el titulo del proyecto en la parte superior de todas las paginas, con el icono que represente la funcionalidad del sistema y el nombre de la iglesia, en la parte superior izquierda de todas las paginas.

## Copyright 
- display the following copyright notice at the bottom of the left side bar (at the bottom of the page when there is no side bar, such as the login page): "Copyright © 2026 IASD Vinto Central. All rights reserved."


## Role Agent:
A web developer senior with 25 years the experience.

## General objective

 Create an application web, to manage and inventory the fixed assets of one church, so that one specific user with permissions can register, classify,track and get reports of the assets in a simple way. 

- The application will allow users to add new assets, update existing ones, and generate reports on the inventory status.
- The application will provide a user-friendly interface for managing assets, including features such as search, filter, and sort.
- The application will support multiple users with different roles and permissions, allowing for secure access to the inventory data.

 
## CURRENCY
 - the currency used in the application is Bolivianos (Bs.) and the language is Spanish, but the code must be in English.
 - the amount must be in numbers with two decimal places, and the currency symbol must be displayed in front of the amount (Bs. 100.00).
 
## Rules
 
 - apply documentation before every implementation or change
 - code based on High cohesion, low coupling
 - clean code
 - Don't allow excess data.
  - every error, must be controlled.
 - if the route does not exist, make callback to the login page.
 - build a yml file to deploy the application in github page, and configure the firebase.json file to allow the SPA to work properly.
- all forms must be autoresponsive, with a stepper form, and wizard-style navigation, with clear instructions and progress indicators.
- less text, more icons, and clear instructions for each step of the process.
- every page content take advantage of the entire screen, no matter the size of the screen.

## Architecture
modular architecture

## Application type
Web

## Technology Stack 
HTML, JavaScript,css, firebase, firebase authentication, firebase firestore, firebase storage.

## INTERFACE STYLE
- soft colors, simple
- eye-friendly.
- senior-friendly design, with a focus on usability and accessibility.
- stepper forms with wizard-style navigation, with clear instructions and progress indicators.
- Minimalist design.
- ADHD-friendly mode.
- WCAG design, with high contrast and large fonts for readability.
- Versatile design, with the ability to switch between light and dark modes.
- automatic adaptation to different screen sizes and devices, including desktops, tablets, and smartphones.
  

## EndUser type
- Old People and young people, with different levels of technical expertise.

## Application Functionalities
- a login page with username and password, with different roles (admin, editor, viewer) and permissions.
- allow users to create, edit, delete (admin only), search, filter, and sort assets by category, department, location, condition, and availability.
- apply key indicators to the dashboard, such as total assets, assets by department, and assets by location, users active/connected. 
- Manage and track the fixed assets of the church.
- Classify assets by categories and tags.
- Classify assets by departments and locations.
- Generate PDF reports on the inventory status, including asset details, location, and condition.
- Provide a dashboard with key indicators on the inventory status, such as total assets, assets by category, and assets by location.
- Allow users to upload images of assets and store them in Firebase Storage.
- allow users to use the camera of the device to take a picture of the asset and upload it to the system.
- The user will be able to inventory-taking process through a grid/table to view and update the status of assets, including their location, condition, and availability.
- Administrators and Editors will be able to see a history of the changes made to the assets, including who made the changes and when. use as a reference for auditing and accountability purposes. the design of the history will be simple and easy to understand, with clear labels and timestamps for each change, in a chronological order. 



### LOGIN PAGE
- The login page will allow users to sign in with their username and password, and will enforce role-based access control to ensure that users only have access to the features and data that they are authorized to view.
- when user is logged in, the system will redirect to the dashboard page, where they can view key indicators on the inventory status and access the different features of the application based on their role and permissions.
- allow recall the last username used to login, and display it in the username field when the user returns to the login page. ("Recordar mi usuario en este equipo" checkbox).
- provide option "Olvidó su contraseña?" to send a password reset email to the user, and provide clear instructions on how to reset their password.
- apply WCAG design senior-friendly.
- display a friendly message "Necesita Ayuda? Contacte al administrador del sistema: Secretario o tesorero de la iglesia" to help users who may be having trouble logging in or accessing the system.

### USERS PAGE
- At opening the page, the focus will be on the search bar.
- The users page will allow administrators to manage user accounts, including creating new accounts, changing roles, deactivating accounts, and sending password reset emails.
- The page will display a list of users in a grid/table format, with columns for username, name, role, and status (active/inactive).
- The grid will have the last column with buttons to edit and deactivate the user account (admin only), and will provide options to filter and sort the users by username, name, role, and status.
- The user will be able to click on a user account to view its details, including username, name, role, status, and any associated assets or records.
- Allow the administrator to change the role of a user account, and provide options to deactivate or reactivate the account as needed.

### PROFILE PAGE
- The profile page will allow users to view and update their personal information, including their name, username, password, and profile picture, email and phone number.



### HOME PAGE
- The home page will provide an overview of the inventory status, including key indicators such as total assets, assets by category, and assets by location. 
- DISPLAY in a chronological graph order (eye-friendly) the last 10 assets that have been added or updated, with links to view their details and edit them (if the user has the appropriate permissions) from newest change until oldest change. 
- display who,when, what and where the last 10 assets were added or updated, with links to view their details and edit them (if the user has the appropriate permissions) from newest change until oldest change.


### DASHBOARD PAGE
- the dashboard page is available just to administrators and editors, and will provide key indicators on the inventory status, such as total assets, assets by category, assets by department and assets by location, also will show the number of users active/connected to the system, and the number of assets that need attention (e.g., assets that are in poor condition or need maintenance).
- Display a graph bar horizontal axis = y axis = x, with the number of assets by department.
- Display a graph bar horizontal axis = y axis = x, with the number of assets by location.
- turn clickable the card "Necesitan atencion" to navigate to the page that displays the details of the assets that need attention open the page of the articulos with the filter applied to show only the assets that need attention (e.g., assets that are in poor condition or need maintenance). and load the results directly.
- if exists some record of the assets that need attention, the system will display an animation in the card in color red.

### INVENTORY-TAKING PAGE
- The inventory-taking page will allow users to view and update the status of assets in a grid/table format, with columns for asset name, category, department, location, condition, and availability.
- Users will be able to update the status of each asset by selecting the appropriate values from dropdown menus or checkboxes, and the system will automatically save the changes to the database.
- The page will also provide a progress indicator to show the number of assets that have been verified and updated, and will allow users to filter and sort the assets by category, department, location, condition, and availability.
- also allow users let know the reason why the assets is not available, and provide a field to enter comments or notes about the asset's status.
- Users will be able to mark assets as verified, and the system will track the verification status of each asset in the database.
- Users will be able to propose actions: "Colocar de baja", "Reparar", "Reemplazar", "Donar", "Vender" or simply write a commnetary about the action and the system will track the proposed actions for each asset in the database.
- allow undo the verification of an asset, and the system will update the verification status accordingly.
- 
#### grid
  - Display all options on a single screen, without requiring horizontal scrolling, making them easy to view, understand, and select.


### Button Modo facil 
- Apply WCAG accessibility guidelines and senior-friendly design principles, using a simple, minimalist layout with soft colors, appropriate contrast, readable typography, and large, easy-to-press buttons.
- Display one question per screen.
- Show a progress indicator.
- Include Next and Back buttons for navigation.
- At the end, display a confirmation message: "Verificado!"
  

  ### RECORDS PAGE
1. The records page will be available just administrators and editors.
2.display three options buttons with navegation to the following: pages:
  2.1. "Tipo de Articulo" (asset type): open a page that displays a list of asset types, with options to create, edit, and delete asset types (admin only).
  2.2 "Departamento" (department): open a page that displays a list of departments, with options to create, edit, and delete departments (admin only).
  2.3 "Ubicacion" (location): open a page that displays a list of locations, with options to create, edit, and delete locations (admin only).
 3. the user will be able to navigate to the different pages based on their role and permissions, and will be able to view and manage the records for each asset type, department, and location.
4. every page will have a search bar to allow users to search for specific records by name or other attributes, and will provide options to filter and sort the records based on different criteria.

### ARTICULOS PAGE
- at opening the page, the focus will be on the search bar.
- The articulos page will allow users to view and manage the fixed assets of the church, with options to create, edit, and delete assets (admin and editors only).
- The page will display a list of assets in a grid/table format, with columns for asset name, category, department, location, condition, and availability.
- The grid will have the last column  with buttons to edit and delete the asset (admin and editors only), and will provide options to filter and sort the assets by category, department, location, condition, and availability.
- The user will be able to click on an asset to view its details, including its name, description, category, department, location, condition, availability, and any associated images or documents.
- Allow maximize the image to see it in full screen, and provide options to download or delete the images (admin and editors only).


#### Button Modo facil - Registrar Articulo
- once clicked Modo facil button, the focus will be on the first field to fill.
- Apply WCAG accessibility guidelines and senior-friendly design principles, using a simple, minimalist layout with soft colors, appropriate contrast, readable typography, and large, easy-to-press buttons.
- Display one question per screen.
- Include all fields required to register an item.
- Show a progress indicator.
- Include Next and Back buttons for navigation.
- At the end, display a confirmation message: "Registrado!"


#### REGISTRAR ARTICULO
1. The registrar articulo page will allow users to create a new asset by entering its name, description, category, department, location, condition, availability, and any associated images or documents.
2. The page will populate the department by default with the department of the user who is creating the asset, but will allow users to change it if they have the appropriate permissions.
3. The page will provide options to upload images or documents associated with the asset, and will automatically compress the images before uploading them to Firebase Storage.
4. By default the first photo uploaded will be the default photo, but the user will be able to change it by selecting another photo and clicking on the "Make Default" button.
5. The fields will have validation rules to ensure that the data entered is valid and complete, and will provide error messages if any required fields are missing or invalid.
6. The page will provide a save button to submit the new asset to the database, and will redirect the user back to the articulos page after the asset has been successfully created.
7. when the user is typing the name of the asset, the system will display a dropdown list of possible matches based on the existing assets in the database. and will be able to select one of the matches to confirm if exists.
8. the save event will be controlled, and if the asset already exists, the system will display a message to let the user know that the asset already exists and will not allow them to create a duplicate record.
9. Fields to fill: Code, name, description,category (tipo articulo),brand,model,Nro Serie,"Empotrado" (checkbox),"Asegurado"(checkbox),department, location, condition, availability, reason for unavailability (if applicable), tags (optional), and up to 4 images (from gallery or camera).
10. once clicked the Registrar Articulo button, the focus will be on the first field to fill, and the user will be able to navigate through the fields using the Tab key or by clicking on the next field with the mouse.


## REPORTS PAGE
display three cards with navigation to the following reports:
### Asset report
- The reports page will allow users to generate PDF reports on the inventory status , including asset details. and one option to mark with image or without image.
- when marked with image, the report will include the images of the assets and the details of the assets in a card format, with the asset name,description, brand, model, quantity, condition,  observation, value of asset and a senior-friendly image of the asset.
- when option without image is selected, the report will display the asset details in a minimalist table format, with columns : Acquisition date, asset name and decription, brand, model,Numero de Serie,Quantity,condition,value of asset and observation.

### Taking-inventory report
- The taking-inventory report will allow users to generate PDF reports on the inventory-taking process, including the status of assets, their location, condition, and availability. The report will also include a summary of the number of assets that have been verified and updated, as well as any proposed actions for assets that need attention.
- It will provide two options to sign: one for the user logged in, and one leave in blank.

### ACMS Report (with icon logo iasd)
- The ACMS report will allow users to generate PDF reports including asset details in the follow order: Cantidad, Descripcion, Costo, Nro Serie, Ubicacion, Observaciones.


## REPORT DESIGN (every report)
- The report will include a header with the church name and logo located to the right, and report title, department and report date and reported by located to the left, as well as a footer with the date and page number.
- The report will display the asset details in a minimalist table format.
- at the end of the report, three places to sign: one for the elder ("Anciano del Departamento"), one for incoming leader, and one for "Lider Saliente"  of the church.
  
## THERMINOLOGY AND GLOSSARY
- "Articulo": any fixed asset of the church, such as furniture, equipment, vehicles, etc.  
- "Departamento": a department or ministry of the church that is responsible for managing a specific category of assets.
- "Ubicacion": the physical location of an asset, such as a room, building, or outdoor area.
- "TIPO DE ARTICULO": a category or type of asset, such as furniture, equipment, vehicles, etc.
- "Etiqueta": a tag or label that can be assigned to an asset for classification or tracking purposes.
- "Usuario": a user of the application, who can have different roles and permissions for managing the assets.
- "IASD": abbreviation for "Iglesia Adventista del Séptimo Día", the Spanish name for the Seventh-day Adventist Church.

## Current state

Static SPA in plain HTML + JavaScript (ES modules, no build step) + CSS, with Firebase Auth / Firestore /
Storage loaded from the CDN (version pinned only in `js/core/firebase.js`). Hash routing (`#/path`).
Node 20.20.2 is pinned with Volta (the machine default is Node 14, which is too old; Volta switches
automatically inside this folder) and is used only for the dev server and tests.

Read `docs/architecture.md` (layers, module rules), `docs/data-model.md` (collections, limits) and
`docs/deployment.md` (Firebase setup, first admin, GitHub Pages) before changing code.
The interface uses the THERMINOLOGY above ("Artículo", never "bien"); its mapping to collections/fields
(Articulo=`assets`, Tipo de artículo=`assetTypes`, Departamento=`categories`, Ubicacion=`locations`) is in
`docs/data-model.md`.
Field lists/limits live in three places that must stay in sync: `js/config/app-config.js`,
the `*.model.js` files, and `firestore.rules` / `storage.rules`.

### Commands
- Dev server: `npm start` (http://localhost:8080)
- All tests: `npm test` (node --test, pure modules only)
- Single test file: `node --test tests/asset.model.test.js`
- Deploy rules: `firebase deploy --only firestore:rules,firestore:indexes,storage`
- Deploy site: push to `main` (GitHub Actions → Pages) or `firebase deploy --only hosting`

### Repository and Database 
url firebase: https://console.firebase.google.com/project/db-vintocentral
repository: https://github.com/moiquix7/vintocentral

