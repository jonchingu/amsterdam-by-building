"""Running routes: loops given as a few waypoints; s14_surroundings finds the path between them on the real network of
footways, cycleways and streets, preferring what is pleasant to run on. Lengths are measured, never written here.

`via` are points in the map's own frame, metres east and south of the Dam (`__dbg.controls.target` in the console reads
them off the page). Each is snapped to the nearest path; a route closes on its first point.
`along` names the streets the description promises: they are preferred, and the step fails if the route misses one.
"""


def T(en, nl):
    return dict(en=en, nl=nl)


ROUTES = [
    dict(id="vondelpark", name=T("Vondelpark loop", "Rondje Vondelpark"),
         text=T("The loop every Amsterdam runner knows: once around the park, under the trees all the way.",
                "Het rondje dat elke Amsterdamse hardloper kent: één keer om het park, de hele weg onder de bomen."),
         via=[(-1200, 1430), (-1800, 1530), (-2200, 1660), (-2590, 1880), (-2350, 2000), (-1950, 1800), (-1500, 1570)],
         along=['Vondelpark']),
    dict(id="canals", name=T("Canal ring", "Grachtengordel"),
         text=T("Out along the Prinsengracht, back along the Herengracht: four centuries of house fronts. Best before nine.",
                "Heen langs de Prinsengracht, terug langs de Herengracht: vier eeuwen gevels. Het mooist vóór negenen."),
         via=[(-480, -560), (-740, -150), (-790, 730), (-390, 1160), (160, 1200), (270, 890), (-394, 725), (-444, 276), (-412, -164)],
         along=['Prinsengracht', 'Herengracht']),
    dict(id="amstel", name=T("Up the Amstel", "Langs de Amstel"),
         text=T("From the Magere Brug along one bank of the river to the Berlagebrug and back along the other.",
                "Van de Magere Brug langs de ene oever naar de Berlagebrug en langs de andere terug."),
         via=[(585, 1081), (668, 1614), (1185, 2871), (1279, 2895), (1305, 2520), (1096, 2242), (809, 1520)],
         along=['Amsteldijk', 'Weesperzijde']),
    dict(id="westerpark", name=T("Westerpark and the gasworks", "Westerpark en de Gasfabriek"),
         text=T("Past the brick gasworks of the Westergasfabriek and out to the allotments by the railway.",
                "Langs de bakstenen Westergasfabriek en door naar de volkstuinen bij het spoor."),
         via=[(-980, -1450), (-1500, -1500), (-2070, -1610), (-2400, -1450), (-1890, -1490)]),
    dict(id="sloterplas", name=T("Around the Sloterplas", "Rondje Sloterplas"),
         text=T("One lap of the lake dug for the sand under the garden cities.",
                "Eén ronde om de plas die werd gegraven voor het zand onder de tuinsteden."),
         via=[(-5000, 180), (-4540, -20), (-4330, 310), (-4800, 1000), (-5190, 1480), (-5600, 1720), (-5800, 1290), (-5810, 650), (-5500, 0)]),
    dict(id="east", name=T("Oosterpark to Flevopark", "Oosterpark naar Flevopark"),
         text=T("Two parks with the streets of the Indische Buurt in between.",
                "Twee parken met de straten van de Indische Buurt ertussen."),
         via=[(1580, 1490), (2070, 1370), (2820, 1200), (3570, 1200), (4150, 1350), (4000, 1650), (3560, 1680), (2950, 1580), (2000, 1640)],
         along=['Oosterpark', 'Flevopark']),
    dict(id="noord", name=T("Noorderpark and the canal", "Noorderpark en het kanaal"),
         text=T("Across the IJ: up through the Noorderpark and along the Noordhollandsch Kanaal to the mill D'Admiraal.",
                "Aan de overkant van het IJ: door het Noorderpark en langs het Noordhollandsch Kanaal naar molen D'Admiraal."),
         via=[(1720, -1800), (1902, -2884), (1984, -3045), (2072, -3273), (2150, -3010), (1960, -2150)],
         along=['Noordhollandschkanaaldijk', 'Noorderpark']),
]
