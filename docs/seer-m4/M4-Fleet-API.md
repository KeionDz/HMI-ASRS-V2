<!-- Text copy of SEER "M4 Fleet API" (https://seer-group.feishu.cn/wiki/Jvkrw1dNWiwFyNkhCogceHa9nOg, last updated Nov 16), captured 2026-12-03 with Playwright. Images not included. The online page is the reference. -->

# Common Logic for HTTP and WebSocket Requests

For the basic specification of the M4 interface, please refer to:M4 HTTP 和 WebSocket 接口文档

# WebSocket Message Format

## WebSocket Service Address

The URL format of M4's WebSocket service address is ws://{m4_ip}:{m4_port}/wsm, for example ws://127.0.0.1:5800/wsm

## WebSocket Request Header

Identity information is placed in the WebSocket request header,xyy-app-id provides the appId,xyy-app-key provides the corresponding appKey. The method for obtaining the appId and appKey is shown in the figure below. Administrators can add the appId and appKey in the Agency account menu of M4

An example of the request header for the WebSocket API interface is shown in the figure below:

## WebSocket Request Message

Request Message

| Filed | Description | Type | Required | Remark |
| id | Request ID | String | No | The unique identifier id of this request, if filled in, will be provided in the  replyToId  field of the response message |
| action | Request Instruction | String | Yes | Request Instruction |
| content | Request Content | String | Yes | Request body, note that if it is JSON data, it needs to be serialized into a string and passed in |

Taking querying the robot's position as an example, as shown in the figure below:

## WebSocket Response Message

| Filed | Description | Type | must exist | Remark |
| action | Response Instruction | String | Yes | Generally composed of a request instruction and "::Replay", such as"Fleet3::RobotsPositionOnly::Query::Reply" |
| content | Response Content | String | Yes | Response information, which is a serialized JSON string; it can be converted to JSON data through deserialization operations |
| id | This field is not used | String | Yes |  |
| replyToId | corresponding request id | String | Yes | indicates which request this response corresponds to |
| userIds | This field is not used | String | Yes |  |

Taking querying the robot's position as an example, the response is shown in the figure below:

# Order

## Create order

Create a new fleet order for the specified scene of fleet.

URL

POST /api/fleet/orders/create

Request Message

CreateOrderReq

| Field | Description | Type | Required | Remark |
| id | Order ID | String | No | If this field is not empty, use this id; otherwise, generate it automatically |
| sceneId | Scene ID | String | Yes | ID of the scene to which the order belongs. |
| sceneName | Scene Name | String | No | Name of the scene to which the order belongs. |
| externalId | External custom order id | String | No | The default value is null. / Users can pass in custom text content, but it cannot exceed 50 characters, such as "ID of upstream business". |
| priority | Priority | Int | No | The default value is 0. The larger the value, the higher the priority. |
| expectedRobotNames | Specify Robot | List<String> | No | The name of the robot that can execute this order. Multiple robots can be specified. |
| expectedRobotGroups | Specify Robot Group | List<String> | No | The name of the robot group that can execute this order. Multiple can be specified. |
| containerId | Container Id | String | No | The number of the container that the robot will operate on. It can be omitted when not needed. |
| containerTypeName | Container Type Name | String | No | The container type name must be the name of a container type that exists in the scene. It can be omitted when not needed. |
| containerDir | Direction of the container placement at the end point | Double | No | Specifies the orientation of the cargo (in the world coordinate system) when it is dropped at the end point. The unit is radians (rad). It can be omitted if not needed. |
| keyLocations | Key Point | List<String> |  | The dispatching system will assign orders based on key locations. If there are order steps, it may not be necessary to pass. Otherwise, a point on the map must be passed. |
| stepFixed | Sealed state | Boolean | No | The default value is false. / • / false indicates that the order is not sealed, the order process is not completed, and additional order steps can be added. After the steps are executed, the order status will change to pending execution. / • / true indicates that the order has been sealed and no more order steps can be added. Only after sealing will the status of the order change to completed after execution. |
| steps | Order Step List | List<CreateStepReq> | No | A collection of one or more steps.  The structure of CreateStepReq  is shown below. It can be omitted or left empty, but note that keyLocations must be passed in this case. |
| tags | Tag of the Order | String | No | Tag of the order |
| taskBatch | Multiple pick-and-drop-off tasks | String | No | For tasks where multi-load robots are expected to pick and drop off items together. |
| robotTags | Robot Tags | String | No | Multiple values are separated by vertical bars, which are used for robots that are expected to match any label to receive orders. |

Response Message

| Filed | Description | Type | Remark |
| orderId | order ID | String | The ID of the newly created order, automatically generated by the dispatching system. |
| externalId | External order ID | String | The content is the content of the  externalId  specified in the request message. |

Request Example

```
{
    "sceneId": "6870D00B569153590E058D3F",
    "sceneName":"s1",
    "priority": 0,
    "expectedRobotNames": [],
    "expectedRobotGroups": [],
    "keyLocations": [],
    "stepFixed": true,
    "tags": "hq",
    "taskBatch":"",
    "robotTags": "robotTag1|robotTag2",
    "steps": [
        {
            "location": "BHQ1_0105_04",
            "rbkArgs": {
                "binTask": "Load"
            },
            "forLoad": true,
            "forUnload": false,
            "withdrawOrderAllowed": true,
            "nextStepSameOrder": false
        },
        {
            "location": "BHQ1_0101_03",
            "rbkArgs": {
                "binTask": "Unload"
            },
            "forLoad": false,
            "forUnload": true,
            "withdrawOrderAllowed": false,
            "nextStepSameOrder": false
        }
    ]
}
```

Response Example

```
{
  "orderId": "TO20250806-000025",
  "externalId": null
}
```

## Add step

Add order steps to non-completed orders.

After calling this interface, the system will sequentially add the order steps in the request after the order steps of the target order.

URL

POST /api/fleet/orders/add-steps

Request Message

AddStepsReq

| Field | Description | Type | Required | Remark |
| orderId | order ID | String | Yes | The ID of the order that requires adding steps. |
| steps | order Step List | List<CreateStepReq> | Yes | A list consisting of one or more order steps. |

CreateStepReq

| Field | Description | Type | Required | Remark |
| id | Step ID | String | No | If this field is not empty, use this id; otherwise, generate it automatically |
| location | Target Location | String | Yes | The target location can be the name of a point on the map or the name of a storage bin. / If the robot is required to go to the operation position to execute binTask, the operation position must be the name of a storage bin. |
| rbkArgs | Action Parameters | Map<String, Any> | No | The default value is null. / • / If the robot does not need to perform an action when moving to the "operation position", the value of the action parameter is null or {}. / • / If the robot is to go to the "work position" to execute a binTask, the format of the action parameter is {"binTask": "the name of the binTask existing on the target storage bin"}, for example {"binTask": "Load"}. / • / If the robot is going to the "operation position" to perform an operation, non-professionals please ignore this situation. |
| forLoad | Pick up goods at this step | Boolean | No | The default value is false. / Within the same step, forLoad and forUnload cannot both be true. / • / false indicates that after the robot completes the current step, the fleet system will not mark the robot as having picked up the goods. / • / true indicates that after the robot completes the current step, the fleet system will mark this robot as in a loaded state. / • / Pickup steps are required and must be true. |
| forUnload | Drop off goods at this step | Boolean | No | The default value is false. / Within the same step, forLoad and forUnload cannot both be true. / • / unload steps are required and must be true. |
| withdrawOrderAllowed | Allow reallocation | Boolean | No | The default value is false. |
| nextStepSameOrder | Mandatory requirement: the next step must use the same order | Boolean | No | The default value is false. |
| opInPlace | Execute in place | Boolean | No | The default value is false. |
| containerId | Container Id | String |  |  |
| containerTypeName | containerType Name | String |  |  |
| unloadContainerDir | Container Dir | Double |  | This is the container dir at point, allowing normal steps to set the container dir |
| unloadContainerDirOrOpposite | The material rack is allowed to face the top angle when placing goods | Boolean |  |  |
| arrivalContainerDir | Container Dir | Double |  | This is the container dir at point, allowing normal steps to set the container dir |
| arrivalDirAllowOpposite | When the point is reached, the material rack allows the vertical angle | Boolean |  |  |

Response Message

None.

Complete Request Example

- •Example of binTask

```
{
  "orderId": "TO20250806-000031",
  "steps": [
    {
      "id": "BZ2026050700000001",
      "location": "AP2483",
      "rbkArgs": {
        "binTask": "Load"
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": true,
      "forUnload": false
    },
    {
      "id": "BZ2026050700000002",
      "location": "AP2480",
      "rbkArgs": {
        "binTask": "Unload"
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": false,
      "forUnload": true
    }
  ]
}
```

- •Example of Operation

```
{
  "orderId": "TO20250806-000031",
  "steps": [
    {
      "id": "BZ2026050700000001",
      "location": "AP2483",
      "rbkArgs": {
        "operation": "ForkLoad"
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": true,
      "forUnload": false
    },
    {
      "id": "BZ2026050700000002",
      "location": "AP2480",
      "rbkArgs": {
        "operation": "ForkUnload",
        "end_height": 0.1
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": false,
      "forUnload": true
    }
  ]
}
```

- •Example of Script

- ◦script_name：script file name

- ◦script_args：script parameters

- ◦script_stage：stage at which the script is executed. 0: Execute script before navigation; 1: Execute script during navigation; 2: Execute script after navigation completes; 3: Script controls navigation. Default is 2

```
{
  "orderId": "TO20250806-000031",
  "steps": [
    {
      "id": "BZ2026050700000001",
      "location": "AP2483",
      "rbkArgs": {
        "operation": "Script",
        "script_name": "syspy/rota.py",
        "script_args": {
          "dir": 60
        },
        "script_stage": 3
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": true,
      "forUnload": false
    },
    {
      "id": "BZ2026050700000002",
      "location": "AP2480",
      "rbkArgs": {
        "operation": "Script",
        "script_name": "syspy/rota.py",
        "script_args": {
          "dir": 60
        },
        "script_stage": 3
      },
      "withdrawOrderAllowed":false,
      "nextStepSameOrder":false,
      "opInPlace":false,
      "forLoad": false,
      "forUnload": true
    }
  ]
}
```

Example of Load Step

```
{
  "location": "AP2483",
  "rbkArgs": {
    "binTask": "Load"
  },
  "forLoad": true,
  "forUnload": false
}
```

Example of Unload Step

```
{
  "location": "AP2484",
  "rbkArgs": {
    "binTask": "Unload"
  },
  "forLoad": false,
  "forUnload": true
}
```

Example steps for going to a certain point and waiting

```
{
  "location": "AP2484",
  "rbkArgs": {
    "binTask": "Wait"
  },
  "forLoad": false,
  "forUnload": false
}
```

## Modify steps

Modify the details of order steps for non-final state orders, and only order steps in the Executable state can be modified. One or more steps can be modified at a time, with steps identified by stepIndex.

URL

POST /api/fleet/orders/update-steps

Request Message

UpdateStepsReq

| Field | Description | Type | Required | Remark |
| orderId | order ID | String | Yes | The ID of the order to which the step belongs. |
| steps | List of Step | List<UpdateStepReq> | Yes | The set of steps to be modified. |

UpdateStepReq

| Field | Description | Type | Required | Remark |
| stepIndex | Step index value | Int | Required before version 6.13.6. For versions 6.13.6 and later, either stepIndex or id is required. | Which step is the current step in its associated order, counting from 0 |
| id | Step ID | String | For versions 6.13.6 and later, either stepIndex or id is required. | Step ID |
| location | Target Location | String |  | Same as the location in CreateStepReq. |
| rbkArgs | Action Parameters | Map<String, Any> |  | Same as rbkArgs of CreateStepReq. |
| forLoad | Pick up goods at this step | Boolean |  | Same as forLoad of CreateStepReq. |
| forUnload | Drop off goods at this step | Boolean |  | Same as forUnload in CreateStepReq. |
| withdrawOrderAllowed | Allows full delegation | Boolean |  | Same as the withdrawOrderAllowed of CreateStepReq. |
| nextStepSameOrder | Mandatory requirement: the next step must use the same order | Boolean |  | Same as nextStepSameOrder in CreateStepReq. |

Response Message

None.

Request Example

```
// Modify the "target location" of the step with the stepIndex 5 in order TO20250806-000030
{
  "orderId": "TO20250806-000030",
  "steps": [
    {
      "stepIndex": 5,
      "location": "AP2483"
    }
  ]
}
```

## Delete step

Delete several steps of non-final state orders, and only steps in the Executable state can be deleted.

URL

POST /api/fleet/orders/delete-steps

Request Message

| Field | Description | Type | Required | Remark |
| orderId | order ID | String | Yes | The ID of the order to which the step to be deleted belongs. |
| stepIds | List of Step IDs | List<String> | Yes | List of step IDs to be deleted. |

Response Message

None.

Request Example

```
{
  "orderId": "TO20250806-000030",
  "stepIds": [
    "68931FBCB805DD4E555D5085",
    "68931FBCB805DD4E555D5087"
  ]
}
```

## Cancel Step

Several steps to cancel the order.

URL

POST /api/fleet/orders/cancel-steps

Request Message

| Name | Meaning | Type | Required | Instructions |
| orderId | Order ID | String | is | The ID of the order to which the step to be cancelled belongs. |
| stepIds | List of Step IDs | List<String> | is | List of step IDs to be cancelled. |

Response Message

None.

Request Example

```
{
  "orderId": "TO20250806-000030",
  "stepIds": [
    "68931FBCB805DD4E555D5085",
    "68931FBCB805DD4E555D5087"
  ]
}
```

## Order sealing

## Batch seal orders

Seal multiple orders.

URL

POST /api/fleet/orders/complete-order-batch

Request Message

| Field | Description | Type | Required | Remark |
| orderIds | ID list of orders | List<String> | Yes | Collection of sealed order IDs |

Response Message

Map<String, ParallelResult<Object>>

| Field | Description | Type | Remark |
| key of Map | robotName or orderId | String | Robot name or order ID related to parallel operations |
| ParallelResult | Parallel operation return value |  |  |

ParallelResult

| Field | Description | Type | Remark |
| ok | Whether the operation related to the robot or the order was successful | Boolean | True indicates success |
| result | Single parallel method returns result | String |  |
| errMsg | Error Message | String | If execution fails, return the reason for failure |

Request Example

```
{
  "orderIds": [
    "TO20250806-000023",
    "TO20250806-000026"
  ]
}
```

Response Example

```
{
    "TO20250806-000023": {
        "ok": true,
        "result": {},
        "errMsg": null
    },
    "TO20250806-000026": {
        "ok": true,
        "result": {},
        "errMsg": null
    }
}
```

## Cancel order

Cancel this order based on the order ID.

If the target order is already in a state where it cannot be cancelled (Completed - Done, Cancelled - Cancelled), the system will not report an error and will ignore the relevant operations.

URL

POST /api/fleet/orders/cancel

Request Message

CancelOrderReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes | ID of the scene to which the order belongs. |
| orderId | order ID | String | Yes | order ID. |

Response Message

None.

Request Example

```
{
    "sceneId": "6870D00B569153590E058D3F",
    "orderId": "TO20250806-000025"
}
```

## Cancel multiple orders

Cancel multiple orders.

If the target order is already in a state where it cannot be cancelled (Completed - Done, Cancelled - Cancelled), the system will not report an error and will ignore the relevant operations.

URL

POST /api/fleet/orders/cancel-batch

Request Message

OrderIdsReq

| Field | Description | Type | Required | Remark |
| orderIds | ID list of orders | List<String> | Yes | Collection of cancelled order IDs |

Response Message

See

Request Example

```
{
  "orderIds": [
    "TO20250806-000009",
    "TO20250806-000006",
    "TO20250806-000005"
  ]
}
```

## Cancel all orders

Cancel all orders of the scene.

URL

POST /api/fleet/orders/cancel-all

Request Message

SceneIdReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes | Scene ID |

Response Message

None.

Request Example

```
{
  "sceneId": "6879DAD928161A50EF3C1ADE"
}
```

## Set order priority

Batch adjust the priority of non-final state orders.

URL

POST /api/fleet/orders/update-priority-batch

Request Message

| Field | Description | Type | Required | Remark |
| orderIds | List of order IDs | List<String> | Yes | List of orders with priority set |
| priority | Priority | Int | Yes | Priority |

Response MessageNone.

Request Example

```
{
  "priority": 3,
  "orderIds": [
    "TO20250806-000028",
    "TO20250806-000027"
  ]
}
```

## Fault Retry

Try to continue executing the faulty order.

Supports batch requests.

URL

POST /api/fleet/orders/retry-failed-orders

Request Message

See: OrderIdsReq .

Response Message

See

Request Example

```
{
  "orderIds": [
    "TO20250806-000010",
    "TO20250806-000034",
    "TO20250806-000015"
  ]
}
```

## Batch order query

Batch query orders.

URL

POST /api/entity/find/many

Request Message

| Field | Description | Type | Required | Remark |
| entityName | Entity Name | String | Yes | Transport fixed value TransportOrder |
| query | Query Conditions | ComplexQuery | No | See  M4 Interface Documentation |
| fuzzy | Fuzzy Query Parameter | String | No | Fuzzy search for the value of order id |
| projection | Specify the fields or properties to return | List<String> | No | Business Object fields can be cropped.null indicates returning all fields |
| sort | Sorting Method | List<String> | No | Field name before - indicates reverse order. + or empty indicates positive order. Support sorting by multiple fields |
| skip | Skip the first N objects | Int | No | null means ignore and skip |
| limit | How many objects are returned at most? | Int | No | null or a negative number indicates no limit |

Response Message

List<TransportOrder>

TransportOrder

(Note: There is no step information in TransportOrder)

| Field | Description | Type | Remark |
| id | Document Number | String | Generally generated by the system |
| sceneId | Scene ID | String | Scene ID |
| sceneName | Scene Name | String | Scene Name |
| status | Documentation Status | OrderStatus | The status of the order has 8 enumerated values: / • / ToBeAllocated / • / Allocated / • / Pending / • / Executing / • / Done / • / Cancelling / • / Cancelled / • / Withdrawing |
| externalId | External custom order ID | String | External order id, currently only used to record the ID of Falcon tasks |
| containerId | Number of the transported container | String |  |
| containerTypeName | Container Type Name | String |  |
| containerDir | Direction of placing the container | Double | radians |
| taskBatch | For tasks where multi-load robots are expected to pick and place together | String | For tasks where multi-load robots are expected to pick and place together |
| priority | Priority | Int |  |
| expectedRobotNames | Expected Execution Robot | List<String> | Robot Name Set |
| expectedRobotGroups | Expected Execution Robot Group | List<String> | Robot Group Name Set |
| keyLocations | Key Point | List<String> |  |
| createdOn | Creation Time | Date |  |
| kind | order Type | OrderKind | The type of order has 4 enumerated values: / • / Business Normal Business Order / • / Parking Docking Order / • / Charging Order / • / IdleAvoid Avoidance Form |
| noLoad | This order does not involve loading or unloading | Boolean | true means not involved |
| fault | order execution has encountered a malfunction | Boolean | true indicates a fault |
| faultReason | Cause of failure | String |  |
| suspended | Robot whether of suspended? | Boolean | true means suspended |
| stepNum | The number of steps in an order | Int |  |
| stepFixed | Order whether of sealed | Boolean | true indicates sealing |
| currentStepIndex | Currently executing order step | Int |  |
| doneStepIndex | order steps that have completed execution | Int |  |
| actualRobotName | Actual Execution Robot | String |  |
| tags | Label | String |  |
| oldRobots | Historical Allocation Robot | List<String> | Only business orders will have oldRobots |
| robotAllocatedOn | Time to dispatch the robot | Date |  |
| loadPoint | Pickup Point | String |  |
| unloadPoint | Drop off point | String |  |
| loaded | whether of pickup complete | Boolean | true indicates completion |
| unloaded | whether of unload complete | Boolean | true indicates completion |
| dispatchCost | Dispatch cost | Double |  |
| withdrawnCount | Number of times of withdrawn | Int |  |
| doneOn | order Completion Time | Date |  |
| processingTime | order processing time | Double | Unit: second |
| executingTime | order Execution Time | Double | Unit: second |
| failureNum | Number of failures | Int |  |
| faultDuration | Fault Duration | Double | Unit: second |
| loadDuration | Pickup Duration | Double | Unit: second, the time from the start to the end of the pick-up step. |
| unloadDuration | Drop off duration | Double | Unit: second, the time from the start to the end of the drop-off step. |
| waitExecuteDuration | Execution waiting duration | Double | Unit: seconds, the time from creation to issuing the first order instruction to the robot. |
| estimateFinishDuration | Estimated Completion Duration | Double | Unit: seconds, only the first dispatch is counted. |

Request Example

```
### batch query by id
{
  "entityName": "TransportOrder",
  "query": {
    "type": "General",
    "field1": "id",
    "operator": "In",
    "value": ["TO20250806-000227","TO20250806-000226","TO20250806-000224"]
    }
}
### Specify return id
{
  "entityName": "TransportOrder",
  "query": {
    "type": "General",
    "field1": "id",
    "operator": "In",
    "value": ["TO20250806-000227","TO20250806-000226","TO20250806-000224"]
    },
  "projection": ["id"]
}
### Fuzzy search for orders with IDs similar to "20250806".
{
  "entityName": "TransportOrder",
  "query": null,
  "fuzzy": "20250806"
}
### Search for sealed orders with a completed status.
{
  "entityName": "TransportOrder",
  "query": {
        "type": "Compound",
        "items": [
            {
                "type": "General",
                "field1": "stepFixed",
                "operator": "Eq",
                "value": "true"
            },
            {
                "type": "General",
                "field1": "status",
                "operator": "Eq",
                "value": "Done"
            }
        ]
    }
}
### Limit the number of queries to 2.
{
  "entityName": "TransportOrder",
  "query": null,
   "limit": 2
}
### Sort by creation time in descending order and limit to 2 records.
{
  "entityName": "TransportOrder",
  "query": null,
  "limit": 2,
  "sort": [
    "-createdOn"
  ]
}
```

Response Example

```
### batch query by id
[
    {
        "unloadDuration": 25.4,
        "robotAllocatedOn": 1754471343888,
        "executingTime": 27.94,
        "oldRobots": null,
        "unloadPoint": "AP26",
        "expectedRobotGroups": [
            "BOX"
        ],
        "createdOn": 1754471343887,
        "stepFixed": true,
        "loaded": true,
        "expectedRobotNames": null,
        "taskBatch": null,
        "modifiedOn": 1754471371828,
        "loadDuration": 1.933,
        "failureNum": 0,
        "sceneId": "6879DAD928161A50EF3C1ADE",
        "actualRobotName": "Box-02",
        "modifiedBy": null,
        "id": "TO20250806-000224",
        "containerId": "container-TO20250806-000224",
        "doneStepIndex": 1,
        "waitExecuteDuration": 0.769,
        "kind": "Business",
        "sceneName": "考核111",
        "fault": false,
        "dispatchCost": 0.0,
        "externalId": null,
        "containerDir": null,
        "priority": 0,
        "version": 9,
        "processingTime": 27.941,
        "faultReason": null,
        "faultDuration": null,
        "unloaded": true,
        "doneOn": 1754471371828,
        "createdBy": null,
        "loadPoint": "AP43",
        "stepNum": 2,
        "keyLocations": [
            "AP43",
            "AP26"
        ],
        "currentStepIndex": 1,
        "containerTypeName": null,
        "status": "Done"
    },
    {
        "unloadDuration": 19.383,
        "robotAllocatedOn": 1754471363206,
        "executingTime": 86.488,
        "oldRobots": null,
        "unloadPoint": "AP41",
        "expectedRobotGroups": [
            "BOX"
        ],
        "createdOn": 1754471363205,
        "stepFixed": true,
        "loaded": true,
        "expectedRobotNames": null,
        "taskBatch": null,
        "modifiedOn": 1754471449695,
        "loadDuration": 10.06,
        "failureNum": 0,
        "sceneId": "6879DAD928161A50EF3C1ADE",
        "actualRobotName": "Box-02",
        "modifiedBy": null,
        "id": "TO20250806-000226",
        "containerId": "container-TO20250806-000226",
        "doneStepIndex": 1,
        "waitExecuteDuration": 0.536,
        "kind": "Business",
        "sceneName": "考核111",
        "fault": false,
        "dispatchCost": 6.0,
        "externalId": null,
        "containerDir": null,
        "priority": 0,
        "version": 11,
        "processingTime": 86.49,
        "faultReason": null,
        "faultDuration": null,
        "unloaded": true,
        "doneOn": 1754471449694,
        "createdBy": null,
        "loadPoint": "AP44",
        "stepNum": 2,
        "keyLocations": [
            "AP44",
            "AP41"
        ],
        "currentStepIndex": 1,
        "containerTypeName": null,
        "status": "Done"
    },
    {
        "unloadDuration": 35.049,
        "robotAllocatedOn": 1754471374404,
        "executingTime": 45.274,
        "oldRobots": null,
        "unloadPoint": "AP33",
        "expectedRobotGroups": [
            "BOX"
        ],
        "createdOn": 1754471374403,
        "stepFixed": true,
        "loaded": true,
        "expectedRobotNames": null,
        "taskBatch": null,
        "modifiedOn": 1754471419678,
        "loadDuration": 7.528,
        "failureNum": 0,
        "sceneId": "6879DAD928161A50EF3C1ADE",
        "actualRobotName": "Box-02",
        "modifiedBy": null,
        "id": "TO20250806-000227",
        "containerId": "container-TO20250806-000227",
        "doneStepIndex": 1,
        "waitExecuteDuration": 0.402,
        "kind": "Business",
        "sceneName": "考核111",
```

## Order pagination query

Paginated query of orders.

URL

POST /api/entity/find/page

Request Message

FindPageReq

| Field | Description | Type | Required | Remark |
| entityName | Entity Name | String | Yes | Transport fixed value TransportOrder |
| query | Query Conditions | ComplexQuery | No |  |
| fuzzy | Fuzzy Query Parameter | String | No |  |
| projection | Specify the fields or properties to return | List<String> | No |  |
| sort | Sorting Method | List<String> | No |  |
| pageNo | Page Number | Int | Yes |  |
| pageSize | Quantity per page | Int | Yes |  |

Response Message

FindPageResult

| Field | Description | Type | Remark |
| pageNo | Page Number | Int |  |
| pageSize | Quantity per page | Int |  |
| total | Total | Long |  |
| page | Queried data | List<TransportOrder> | Here returns the order entity |

Request Example

```
POST http://localhost:5173/api/entity/find/page
{
  "entityName": "TransportOrder",
  "query": null,
  "pageNo": 1,
  "pageSize": 50,
  "sort": [
    "-createdOn"
  ]
}
```

Response Example

There are too many items, so only one is shown here

```
{
  "pageNo": 1,
  "pageSize": 50,
  "total": 1681,
  "page": [
    {
      "unloadDuration": null,
      "robotAllocatedOn": null,
      "executingTime": 0,
      "oldRobots": null,
      "unloadPoint": null,
      "expectedRobotGroups": null,
      "createdOn": 1754467545831,
      "stepFixed": true,
      "loaded": false,
      "expectedRobotNames": [
        "Box-01"
      ],
      "taskBatch": null,
      "modifiedOn": 1754467557706,
      "loadDuration": null,
      "failureNum": 0,
      "sceneId": "6879DAD928161A50EF3C1ADE",
      "actualRobotName": "Box-01",
      "modifiedBy": null,
      "id": "TO20250806-000059A",
      "containerId": null,
      "doneStepIndex": 0,
      "waitExecuteDuration": 0.014,
      "kind": "IdleAvoid",
      "sceneName": "test111",
      "fault": false,
      "dispatchCost": null,
      "externalId": null,
      "containerDir": null,
      "priority": 0,
      "version": 4,
      "processingTime": 11.877,
      "faultReason": null,
      "faultDuration": null,
      "unloaded": false,
      "doneOn": 1754467557706,
      "createdBy": null,
      "loadPoint": null,
      "stepNum": 1,
      "keyLocations": [
        "AP9"
      ],
      "currentStepIndex": 0,
      "containerTypeName": null,
      "status": "Done"
    }
  ]
}
```

## Query details of a single order

Query the details of the target order.

Note:

- •/api/entity/find/one The interface is used to query a single entity, where query conditions can be specified, and field queries can also be specified. If querying TransportOrder, only the entity will be returned.

- •/api/fleet/orders/query-order-detail?orderId=xxx interface returns all details of the specified order, including the order and order steps.

URL

GET /api/fleet/orders/query-order-detail?orderId=xxx

URL Parameter

| Field | Description | Type | Required | Remark |
| orderId | order ID | String | Yes | order ID of the query |

Request Message

None.

Response Message

order-detail

| Field | Description | Type | Remark |
| id | Order ID | String | Generally generated by the system |
| sceneId | Scene ID | String | Scene ID |
| sceneName | Scene Name | String |  |
| status | Order Status | OrderStatus | The status of the order has 8 enumerated values: / • / ToBeAllocated / • / Allocated / • / Pending / • / Executing / • / Done / • / Cancelling / • / Cancelled / • / Withdrawing |
| externalId | External custom order ID | String |  |
| containerId | Id of the transported container | String |  |
| containerTypeName | Container Type Name | String |  |
| containerDir | Direction of placing the container | Double | radian |
| taskBatch | For tasks where multi-load robots are expected to pick and place together | String |  |
| priority | Priority | Int |  |
| expectedRobotNames | Expected Execution Robot | List<String> | Robot Name Set |
| expectedRobotGroups | Expected Execution Robot Group | List<String> | Robot Group Name Set |
| keyLocations | Key Point | List<String> |  |
| createdOn | Creation Time | Date |  |
| kind | order Type | OrderKind | The type of order has 4 enumerated values: / • / Business Normal Business Order / • / Parking Docking Order / • / Charging Order / • / IdleAvoid Avoidance Form |
| noLoad | This order does not involve loading or unloading | Boolean | True means not involved |
| fault | order execution has encountered a malfunction | Boolean | True indicates a fault |
| faultReason | Cause of failure | String |  |
| stepNum | The number of steps in an order | Int |  |
| stepFixed | Order whether of sealed | Boolean | True indicates sealing |
| currentStepIndex | Currently executing order step | Int |  |
| doneStepIndex | order steps that have completed execution | Int |  |
| actualRobotName | Actual Execution Robot | String |  |
| tags | Label | String |  |
| oldRobots | Historical Allocation Robot | List<String> | Only business orders will have oldRobots |
| robotAllocatedOn | Time to dispatch the robot | Date |  |
| loadPoint | Pickup Point | String |  |
| unloadPoint | Drop off point | String |  |
| loaded | Whether of pickup conplete | Boolean | True indicates completion |
| unloaded | Whether of unload conplete | Boolean | True indicates completion |
| dispatchCost | Dispatch cost | Double |  |
| doneOn | order Completion Time | Date |  |
| processingTime | order processing time | Double | Unit: second |
| executingTime | order Execution Time | Double | Unit: second |
| failureNum | Number of failures | Int |  |
| faultDuration | Fault Duration | Double | Unit: second |
| loadDuration | Pickup Duration | Double | Unit: second, the time from the start to the end of the pick-up step. |
| unloadDuration | Drop off duration | Double | Unit: second, the time from the start to the end of the drop-off step. |
| waitExecuteDuration | Execution waiting duration | Double | Unit: seconds, the time from creation to issuing the first order instruction to the robot. |
| estimateFinishDuration | Estimated Completion Duration | Double | Unit: seconds, only the first dispatch is counted. |
| executionReject | Reasons why this order cannot be executed | RejectReason |  |
| steps | Steps of order | List<EntityValue> |  |

steps

| Field | Description | Type | Remark |
| id | Step ID | String |  |
| orderId | order ID | String | Associated order |
| stepIndex | Which step of the order | Int | Start from 0 |
| status | Step Status | StepStatus | The status of the order step has 4 enumerated values: / 1. / Executable: Executable / 2. / Executing: being executed / 3. / Done: Completed / 4. / Cancelled: User cancelled. |
| withdrawOrderAllowed | Whether to allow reallocation of orders | Boolean | True means allowed |
| location | Point or Storage Bin | String |  |
| percentage | Path Percentage | Double |  |
| rbkArgs | Action Parameters | String |  |
| forLoad | Pick up goods at this step | Boolean | True indicates pick-up |
| forUnload | Unload goods at this step | Boolean | True means unloading |
| createdOn | Creation Time | Date |  |
| startOn | Start Time | Date |  |
| endOn | End Time | Date |  |
| processingTime | order Step Processing Time | Double | Unit: second |
| executingTime | order Step Execution Time | Double | Unit: second |
| nextStepSameOrder | Mandatory requirement: the next step cannot switch orders | Boolean | True is the requirement |
| opInPlace | Execute in place | Boolean |  |
| enableInPlaceWait | Whether to enable in-place waiting for the step | Boolean |  |

RejectReason

| Field | Description | Type | Remark |
| code | Rejected Code | String |  |
| params | Parameter | List<Object> |  |

Request Example

```
GET http://localhost:5173/api/fleet/orders/query-order-detail?orderId=TO20250806-000055
```

Response Example

```
{
    "unloadDuration": null,
    "robotAllocatedOn": null,
    "executingTime": null,
    "oldRobots": null,
    "unloadPoint": "AP125",
    "expectedRobotGroups": [
        "AMR"
    ],
    "createdOn": 1754467471825,
    "stepFixed": true,
    "loaded": false,
    "expectedRobotNames": null,
    "taskBatch": null,
    "modifiedOn": 1754467471825,
    "loadDuration": null,
    "failureNum": 0,
    "sceneId": "6879DAD928161A50EF3C1ADE",
    "actualRobotName": null,
    "modifiedBy": null,
    "id": "TO20250806-000055",
    "containerId": "container-TO20250806-000055",
    "doneStepIndex": -1,
    "waitExecuteDuration": null,
    "executionReject": null,
    "kind": "Business",
    "sceneName": "考核111",
    "fault": false,
    "dispatchCost": null,
    "externalId": null,
    "containerDir": null,
    "priority": 0,
    "version": 0,
    "steps": [
        {
            "executingTime": 0.0,
            "nextStepSameOrder": false,
            "withdrawOrderAllowed": true,
            "orderId": "TO20250806-000055",
            "startOn": null,
            "version": 0,
            "createdOn": 1754467471824,
            "processingTime": 0.0,
            "forUnload": false,
            "modifiedOn": 1754467471824,
            "stepIndex": "0",
            "createdBy": null,
            "endOn": null,
            "modifiedBy": null,
            "location": "AP110",
            "id": "TO20250806-000055-Step0",
            "rbkArgs": "{\"operation\":\"Load\"}",
            "status": "Executable",
            "forLoad": true
        },
        {
            "executingTime": 0.0,
            "nextStepSameOrder": false,
            "withdrawOrderAllowed": false,
            "orderId": "TO20250806-000055",
            "startOn": null,
            "version": 0,
            "createdOn": 1754467471824,
            "processingTime": 0.0,
            "forUnload": true,
            "modifiedOn": 1754467471824,
            "stepIndex": "1",
            "createdBy": null,
            "endOn": null,
            "modifiedBy": null,
            "location": "AP125",
            "id": "TO20250806-000055-Step1",
            "rbkArgs": "{\"operation\":\"Unload\"}",
            "status": "Executable",
            "forLoad": false
        }
    ],
    "processingTime": null,
    "faultReason": null,
    "faultDuration": null,
    "unloaded": false,
    "doneOn": null,
    "createdBy": null,
    "loadPoint": "AP110",
    "allocationReject": {
        "code": "AllRobotUnDispatchable",
        "params": [
            {
                "SW500": "RobotNoMoreBin"
            }
        ]
    },
    "stepNum": 2,
    "keyLocations": [
        "AP110",
        "AP125"
    ],
    "currentStepIndex": -1,
    "containerTypeName": null,
    "status": "ToBeAllocated"
}
```

## Order Suspended

Suspend the order

URL

POST /api/fleet/orders/set-suspended

Request Message

OrderIdsReq

| Field | Description | Type | Required | Remark |
| orderIds | order list | List<String> | Yes |  |

Response Message

| Field | Description | Type | Remark |
| None | Pending Results | Map<String, Any> |  |

## Cancel Order Suspension

URL

POST /api/fleet/orders/unset-suspended

Request Message

OrderIdsReq

| Field | Description | Type | Required | Remark |
| orderIds | order list | List<String> | Yes |  |

Response Message

| Field | Description | Type | Remark |
| None | Cancel Pending Results | Map<String, Any> |  |

## WebSocket Query Order Details

Request action

WebSocket Fleet::OrderDetail

Request Message

OrderReq

| Field | Description | Type | Required | Remark |
| orderId | order ID | String | Yes |  |

Respond to action

Fleet::OrderDetail::Reply

Response Message

Same as querying the details of a single order

Request Example

```
{
    "action": "Fleet::OrderDetail::Query",
    "content": "{\"orderId\":\"TO20250806-000601\"}"
}
```

Response Example

```
{
    "action":"Fleet::OrderDetail::Reply",
    "content": "Same as query the details of a single order"
}
```

## Register callback event

Callback event when the registration order or step status changes

URL

POST /api/fleet/orders/callback-add

Request Message

FleetHttpCallbackReq

| Name | Meaning | Type | Required | Description |
| eventNameList | Event List | Set<String> | is |  |
| url | A complete URL starting with http or https | String | is |  |
| maxRetryNum | Maximum number of retries | Int | No |  |
| retryDelay | Retry interval | Long | No | Unit: Millisecond |

Events supported by eventNameList

| Event Name | Meaning | Callback content |
| Fleet::Order::Create | Order Creation | Order Information |
| Fleet::Order::Assigned | Order distribution | Order Information |
| Fleet::Order::Unassigned | Transport order withdrawn | Order Information |
| Fleet::Order::Cancelled | Order Cancellation | Order Information |
| Fleet::Order::Done | Order completed | Order Information |
| Fleet::Order::UnsetFault | Transport order fault clearing | Order Information |
| Fleet::OrderStep::Add | Add steps | Order Information |
| Fleet::OrderStep::Remove | Deletion steps | Order Information, Index corresponding to the step |
| Fleet::OrderStep::Executing | Perform the steps | Order Information, Index corresponding to the step |
| Fleet::OrderStep::Cancelled | Cancel steps | Order Information, Index corresponding to the step |
| Fleet::OrderStep::Withdrawn | Withdrawal step | Order Information, Index corresponding to the step |
| Fleet::OrderStep::Done | Steps to complete | Order Information, Index corresponding to the step |

Example of a callback request that occurred

The request method is POST, and the content of the request body is as follows:

```
{
  "timestamp": timestamp,
  "eventName": "Fleet::Order::Create",
  "order": json String,
  "status": order status
}
```

Response Message

None

## Delete Callback Event

Callback event when the registration order or step status changes

URL

POST /api/fleet/orders/callback-remove

Request Message

FleetHttpCallbackReq

| Name | Meaning | Type | Required | Description |
| eventNameList | Event List | Set<String> | is |  |
| url | Complete URL starting with http or https | String | is |  |

Response Message

None

# Robot

## Common Business Objects of Robots

RobotSelfReport

| Name | Description | Type | Remark |
| error | Robot has error | Boolean |  |
| errorMsg | Reason for Error | String |  |
| timestamp | Time to obtain the robot report | Date |  |
| main | Main Fields | RobotSelfReportMain |  |
| rawReport | Original Message | EntityValue |  |
| lastReportTime | The most recent reporting time of the robot under optical communication | Date |  |

RobotSelfReportMain

| Field | Description | Type | Remark |
| battery | Battery Level | Double | Value is between 0 and 1 |
| x | Robot position x-coordinate | Double | Accuracy to three decimal places, unit: m |
| y | Robot position y-coordinate | Double | Accuracy to three decimal places, unit: m |
| direction | Robot front orientation | Double | Unit: rad |
| currentMap | Current map name | String |  |
| currentMapMd5 | Current Map MD5 | String |  |
| currentMapNotMatched | Whether the MD5 of the map with the same name in the group is equal with the robot | Boolean |  |
| currentPoint | Current Site Name | String |  |
| blocked | blocked (obstacle, other robots or complex) | Boolean |  |
| blockedReason | Reasons for being blocked | Int | 0 = Ultrasonic (Ultrasound) / 1 = Laser (laser) / 2 = Fallingdown (Fall Prevention Sensor) / 3 = Collision (Collision Sensor) / 4 = Infrared (Infrared Sensor) / 5 = Lock (Vehicle Lock Switch) / 6 = Dynamic Obstacle / 7 = Virtual Laser Point / 8 = 3D Camera |
| charging | Charging | Boolean |  |
| emergency | Emergency Stop Pressed | Boolean |  |
| softEmc | Soft Emergency Stop Pressed | Boolean |  |
| relocStatus | Relocation Status | RelocStatus | Init -> Relocation Initializing / Success -> Relocation Successful / Relocing -> Relocating / Loading -> Map Loading |
| confidence | Position Confidence Level | Double | Value ranges from 0 to 1 |
| todayOdo | Today's mileage | Double | Unit: m |
| odo | Accumulated Driving Distance | Double | Unit: m |
| isControlled | Robot is controlled by fleet | Boolean |  |
| controller | Name of the control right owner | String |  |
| controlledByFleet | Subject to fleet Control | Boolean |  |
| controlledByFleetOrFree | Under fleet Control or Free | Boolean |  |
| alarms | Alarm | List<RobotAlarm> |  |
| loadRelations | Robot Cargo Status | List<RobotLoadRelation> |  |
| velocity | Linear velocity of the robot in the x-direction of the robot coordinate system | Double | Unit: m/s; positive values indicate forward movement, while negative values indicate backward movement |
| rotateVelocity | Robot angular velocity | Double | Unit: rad/s |
| timestamp | Time to obtain the robot's position | Date |  |
| moveStatusInfo | Robot navigation information | String |  |
| bins | Container information on the robot | List<RobotSelfBin> |  |
| batteryCycle | Number of battery charge-discharge cycles | Int |  |
| currentNavTaskId | The ID of the path navigation that the robot is currently executing or has recently executed | String |  |
| currentNavTaskStatus | The status of the path navigation that the robot is currently executing or has recently executed | Int |  |
| withGoingNavTask | Whether the robot has a path navigation currently being executed | Boolean |  |
| forkHeight | Height of forklift forks | Double |  |
| needFullCharge | Whether the robot needs maintenance charge | Boolean |  |

RobotBin

| Field | Description | Type | Remark |
| index | Robot Storage Bin ID | Int | refers to the number of the storage bin, starting from 0, and supports N+1, i.e., the storage bin with an index of 999 |
| containerId | Container ID | String | refers to the goods number |
| orderId | Description of the container | String | order number associated with this shipment |
| status | Container Status | String | • / Empty -> Empty / • / Reserved -> Occupied, goods will be dropped off at this storage bin soon / • / Filled -> In Stock / • / Cancelled -> The order was cancelled after loading, and the goods need manual handling |

UiRobotStand

| Field | Description | Type | Remark |
| x | Position coordinate x | Double |  |
| y | Position coordinate y | Double |  |
| d | Orientation | Double | Unit: rad |
| areaId | Location area ID | Int |  |
| map | Current Map | String |  |
| p | Current point name | String | may be empty if not at the point |
| lTime | Time to obtain the robot's position | Date |  |

PathPosition

| Field | Description | Type | Remark |
| pathId | Path ID | Long |  |
| pathKey | Path Key | String |  |
| pathPercentage | Position on the path | Double |  |
| pathDistance | Distance from the robot's current position to this path | Double |  |
| fromPointName | Starting Point Name | String |  |
| toPointName | Destination Name | String |  |

EntityValue

EntityValue is a Business Object of type Map<String, Object>.

RobotAlarm

| Field | Description | Type | Remark |
| level | Alarm Level | RobotAlarmLevel | Info / Warning / Error / Fatal |
| code | Error Code | String |  |
| message | Error Message | String |  |
| times | Number of repetitions | Int |  |
| timestamp | Error reporting time | Date |  |

Polygon

| Field | Description | Type | Remark |
| points | point | List<Point2D> |  |
| type | Shape | PolygonShape | Other / Rect |

RobotLoadRelation

| Field | Description | Type | Remark |
| type | Goods Type | String |  |
| id | Goods ID | String | Generally the container number |
| points | Shape | List<Point2D> |  |
| direction | Direction | Double |  |

Point2D

| Field | Description | Type | Remark |
| x | X Coordinate | Double |  |
| y | y coordinate | Double |  |

SpaceResource

| Field | Description | Type | Remark |
| type | Type | SpaceResourceType | Rect -> Rectangle / Circle -> Circle / Polygon -> Polygon |
| points | Vertex coordinates, or center coordinates if it is a circle | List<Point2D> |  |
| radius | Radius of the circle | Double |  |

RobotSelfBin

| Field | Description | Type | Remark |
| rbkBinId | Index | Int | Starting from 0, if it is N+1, then it is 999 |
| containerId | Backpack Name | String |  |
| desc | Description | String |  |
| occupied | Occupied | Boolean |  |

## Add a robot

Add a robot to the specified scene.

URL

POST /api/fleet/scenes/{sceneId}/robot/create

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

SceneRobot

| Field | Description | Type | Required | Remark |
| robotName | Robot Name | String | No | is empty by default |
| disabled | disabled | Boolean | No | Default false |
| remark | Remarks | String | No | is empty by default |
| groupId | Group ID | Int | No | Default is 0 |
| tags | Label | List<String> | No | is empty by default |
| vendor | Brand | RobotVendor | No | The default is Seer. / Value of RobotVendor: / Seer -> Seer / Hai -> Hairou / Hik -> Hikvision |
| selfBinNum | Robot Storage Capacity | Int | No | Indicates how many goods can be carried at once, the default is 1. |
| image | Image | Object | No | Default is empty |
| connectionType | Connection method between robot and dispatching | RobotConnectionType | No | The default value is null. Values of RobotConnectionType: / FleetToRobot -> fleet Connect Robot / RobotToFleet -> Robot Connects to Scheduler / GwWs -> GW Report |
| robotIp | Robot IP | String | No | Required when connectionType is FleetToRobot |
| robotPortStart | Robot Starting Port | Int | No | Request the TCP starting port of the robot |
| ssl | Connect using SSL encryption | Boolean | No | Default null, used by HAIROU |
| gwAuthId | Gateway User ID | String | No | Required when connectionType is GwWs |
| gwAuthSecret | Gateway Login Key | String | No | Required when connectionType is GwWs |
| simulated | whether robot is simulated | Boolean | No | Default false, if true, automatically create a simulation robot |
| plusOne | Whether robot supports N + 1 mode | Boolean | No | Multi-storage robot usage, default is false |

Response Message

None.

Request Example

```
### create robot
# success response 200
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/create
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "robotName": "AMB-01",
  "disabled": false,
  "remark": "",
  "groupId": 1,
  "tags": [],
  "vendor": "Seer",
  "selfBinNum": 1,
  "image": null,
  "connectionType": "FleetToRobot",
  "robotIp": "192.168.10.205",
  "robotPortStart": null,
  "ssl": null,
  "gwAuthId": "",
  "gwAuthSecret": "",
  "simulated": false,
  "plusOne": false
}
```

## Add multiple robots

Batch create robots for the specified scene.

URL

POST /api/fleet/scenes/{sceneId}/robot/create/batch

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

| Field | Description | Type | Required | Remark |
| None | None | List<SceneRobot> | Yes | Robot Array |

Response Message

None.

Request Example

```
### batch create robots
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/create/batch
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
[
    {
      "robotName": "AMB-02",
      "disabled": false,
      "remark": "",
      "groupId": 1,
      "tags": [],
      "vendor": "Seer",
      "selfBinNum": 1,
      "image": null,
      "connectionType": "FleetToRobot",
      "robotIp": "192.168.10.201",
      "robotPortStart": null,
      "ssl": null,
      "gwAuthId": "",
      "gwAuthSecret": "",
      "simulated": false,
      "plusOne": false
    },
    {
      "robotName": "AMB-03",
      "disabled": false,
      "remark": "",
      "groupId": 1,
      "tags": [],
      "vendor": "Seer",
      "selfBinNum": 1,
      "image": null,
      "connectionType": "FleetToRobot",
      "robotIp": "192.168.10.206",
      "robotPortStart": null,
      "ssl": null,
      "gwAuthId": "",
      "gwAuthSecret": "",
      "simulated": false,
      "plusOne": false
    }
]
```

## Add a specified number of robots

Generate a specified number of robots with a specified prefix for a specified scene.

URL

POST /api/fleet/scenes/{sceneId}/robot/create/auto-batch

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

CreateRobotBatchReq

| Field | Description | Type | Required | Remark |
| robotNamePrefix | Robot Name Prefix | String | Yes | Generate regular names based on prefixes |
| count | Number of robots created | Int | Yes | Upper limit 5000 |
| remark | Remarks | String | No | Default is an empty string |
| groupId | Group ID | Int | No | Default is 0 |
| tags | Label | List<String> | No | is empty by default |
| vendor | Brand | RobotVendor | No | The default is Seer. / Value of RobotVendor: / Seer -> Seer / Hai -> Hairou / Hik -> Hikvision |
| selfBinNum | Robot Storage Capacity | Int | No | Indicates how many goods can be carried at once, the default is 1. |
| image | Image | Object | No | Default is empty |
| connectionType | Connection method between robot and dispatching | RobotConnectionType | No | The default value is null. Values of RobotConnectionType: / FleetToRobot -> fleet Connect Robot / RobotToFleet -> Robot Connects to Scheduler / GwWs -> GW Report |
| robotIpStart | Robot Starting IP | String | No | Required when connectionType is FleetToRobot |
| robotPortStart | Robot Starting Port | Int | No | Request the TCP starting port of the robot |
| ssl | Connect using SSL encryption | Boolean | No | Default null, used by HAIROU |
| gwAuthId | Gateway User ID | String | No | Required when connectionType is GwWs |
| gwAuthSecret | Gateway Login Key | String | No | Required when connectionType is GwWs |
| simulated | Whether robot is simulated | Boolean | No | Default false, if true, automatically create a simulation robot |
| plusOne | Whether robot supports N+1 mode | Boolean | No | Multi-storage robot usage, default is false |

Response Message

None.

Request Example

```
### create specified number robots
# success response 200
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/create/auto-batch
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "robotNamePrefix": "AMB",
  "count": 10,
  "remark": "",
  "groupId": 1,
  "tags": [],
  "vendor": "Seer",
  "selfBinNum": 1,
  "image": null,
  "connectionType": "FleetToRobot",
  "robotIp": "192.168.10.205",
  "robotPortStart": null,
  "ssl": null,
  "gwAuthId": "",
  "gwAuthSecret": "",
  "simulated": false,
  "plusOne": false
}
```

## Delete multiple robots

Batch delete specified robots for a specified scene based on the robot name.

URL

POST /api/fleet/scenes/{sceneId}/robot/remove

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

DeleteRobotsReq

| Field | Description | Type | Required | Remark |
| robotNames | Robot Name Set | List<String> | Yes |  |

Response Message

None.

Request Example

```
### delete multiple robot
# success response 200
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/remove
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "robotNames": ["AMB-01", "AMB-02"]
}
```

## Update a robot configuration

Update the robot configuration under the specified scene.

URL

POST /api/fleet/scenes/{sceneId}/robot/update/config

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

SceneRobot

Response Message

None.

Request Example

```
### update robot config
# success response 200
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/update/config
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "robotName": "AMB-01",
  "disabled": false,
  "remark": "",
  "groupId": 1,
  "tags": [],
  "vendor": "Seer",
  "selfBinNum": 1,
  "image": null,
  "connectionType": "FleetToRobot",
  "robotIp": "192.168.10.205",
  "robotPortStart": null,
  "ssl": null,
  "gwAuthId": "",
  "gwAuthSecret": "",
  "simulated": false,
  "plusOne": false
}
```

## Batch update robot configuration

Update the corresponding robot in the specified scene based on the robot name and the specified configuration.

URL

POST /api/fleet/scenes/{sceneId}/robot/update/config/batch

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

UpdateRobotConfigBatchReq

| Field | Description | Type | Required | Remark |
| robotNames | Robot Name Set | List<String> | Yes |  |
| config | Robot Configuration | SceneRobotDefaultNull | Yes |  |

SceneRobotDefaultNull

| Field | Description | Type | Required | Remark |
| disabled | Whether to deactivate | Boolean | No | Default false |
| remark | Remarks | String | No | is empty by default |
| groupId | Group ID | Int | No | Default is 0 |
| tags | Label | List<String> | No | is empty by default |
| vendor | Brand | RobotVendor | No | The default is Seer. / Value of RobotVendor: / Seer -> Seer / Hai -> Hairou / Hik -> Hikvision |
| selfBinNum | Robot Storage Capacity | Int | No | Indicates how many goods can be carried at once, the default is 1. |
| image | Image | Object | No | Default is empty |
| connectionType | Connection method between robot and dispatching | RobotConnectionType | No | The default value is null. Values of RobotConnectionType: / FleetToRobot -> fleet Connect Robot / RobotToFleet -> Robot Connects to Scheduler / GwWs -> GW Report |
| robotIp | Robot IP | String | No | Required when connectionType is FleetToRobot |
| robotPortStart | Robot Starting Port | Int | No | Request the TCP starting port of the robot |
| ssl | Connect using SSL encryption | Boolean | No | Default null, used by HAIROU |
| gwAuthId | Gateway User ID | String | No | Required when connectionType is GwWs |
| gwAuthSecret | Gateway Login Key | String | No | Required when connectionType is GwWs |
| simulated | Whether robot is simulated | Boolean | No | Default false, if true, automatically create a simulation robot |
| plusOne | Whether robot supports N+1 mode | Boolean | No | Multi-storage robot usage, default is false |

Response Message

See

Request Example

```
### batch update robot config
# success response 200
POST http://localhost:5173/api/fleet/scenes/4564564446Ssfd5/robot/update/config/batch
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "robotNames": ["AMB-01", "AMB-02"],
  "config": {
      "disabled": false,
      "remark": "",
      "groupId": 1,
      "tags": [],
      "vendor": "Seer",
      "selfBinNum": 1,
      "image": null,
      "connectionType": "FleetToRobot",
      "robotIp": "192.168.10.205",
      "robotPortStart": null,
      "ssl": null,
      "gwAuthId": "",
      "gwAuthSecret": "",
      "simulated": false,
      "plusOne": false
    }
}
```

## Reconnect

When the robot is disconnected, use this interface to attempt to reconnect the robot.

URL

POST /api/fleet/robots/reconnect

Request Message

ReconnectReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotNames | Robot Name Set | List<String> | No | Default is null, i.e., no robots will be updated |

Response Message

See

Request Example

```
### reconnect robot
# success response 200
POST http://localhost:5173/api/fleet/robots/reconnect
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "sceneId": "45748sdf450DB",
  "robotNames": ["AMB-01", "AMB-02"]
}
```

## Modify order acceptance status

When you want the robot to stop accepting orders/start accepting orders, you can achieve this through this interface.

URL

POST /api/fleet/robots/off-duty

Request Message

UpdateOffDutyReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotNames | Robot Name Set | List<String> | Yes |  |
| offDuty | will not accept orders | Boolean | No | Default false, indicating available to accept orders |

Response Message

See

Request Example

```
### set robot not accept order
# success response 200
POST http://localhost:5173/api/fleet/robots/off-duty
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "sceneId": "45748sdf450DB",
  "robotNames": ["AMB-01", "AMB-02"],
  "offDuty": true
}
```

## Get information about all robots

Query information about all robots in a specified scene.

URL

GET /api/fleet/robots/all-all

Request Message

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | No | If an ID is specified, sceneName will be ignored. At least one of sceneId and sceneName must be filled in. |
| sceneName | Scene Name | String | No | When sceneId is not filled in, use sceneName. At least one of sceneId and sceneName must be filled in. |
| rawAll | Simultaneously obtain the original message information of the robot. | Boolean | No | The default value is false. / When the value of rawAll is true, the retrieved robot information will also include information reported by the robot itself and not processed by the fleet system, with the corresponding field being raw. / Only versions released after 6.2.1 are supported. |
| robotNames | Get information about only these robots | String | No | The default value is blank. / e.g. robotNames=sim_01, sim_02, indicates that only these two robots are queried. / Only versions released after 6.13.1 are supported |

Response Message

Map<String, UiRobotReport>

| Field | Description | Type | Remark |
| None | None | Map<String, UiRobotReport> | key is the robot name, value is the robot information |

Request Example

```
### query all robot information
# success response
GET http://localhost:5173/api/fleet/robots/all-all?sceneId=5646fd4545Bd&sceneName=test&rawAll=true
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
```

Response Example

UiRobotReport has multiple information dimensions, and only one robot's information is shown in the example.

```
{
  "SW500-18": {
    "name": "SW500-18",
    "offDuty": false,
    "online": true,
    "disabled": false,
    "mock": true,
    "rTime": 1768282387769,
    "groupId": 0,
    "groupName": "RobotGroup-1",
    "x": -46.141,
    "y": 55.947,
    "d": -3.14159,
    "p": "LM762",
    "bp": "LM762",
    "v": 0.0,
    "rv": 0.0,
    "areaId": 0,
    "map": "PHILIPS-2F(11-17).smap",
    "mapMd5": "1e43fbf3e70b00f49d88b55dc983b11b",
    "cff": true,
    "controller": "M4QuickFleet",
    "emc": false,
    "sEmc": false,
    "blocked": false,
    "alarms": [],
    "collision": {
        "points": [
            {
                "x": -0.455,
                "y": 0.365
            },
            {
                "x": 0.455,
                "y": 0.365
            },
            {
                "x": 0.455,
                "y": -0.365
            },
            {
                "x": -0.455,
                "y": -0.365
            }
        ],
        "type": "Other",
        "ignoreRobotSafeDist": null,
        "ignoreLoadSafeDist": null,
        "empty": false
    },
    "battery": 1.0,
    "charging": false,
    "c": 0.53955,
    "reloc": "Success",
    "to": 0.0,
    "raw": {
        "ret_code": 0,
        "battery_level": 1.0,
        "battery_cycle": 0,
        "needFullCharge": false,
        "x": -46.141,
        "y": 55.947,
        "vx": 0.0,
        "w": 0.0,
        "angle": -3.141592653589793,
        "current_station": "LM762",
        "blocked": false,
        "charging": false,
        "current_map": "PHILIPS-2F(11-17).smap",
        "vehicle_id": "SW500-18",
        "current_lock": {
            "nick_name": "M4QuickFleet",
            "locked": true
        },
        "reloc_status": 1,
        "fatals": [],
        "errors": [],
        "warnings": [],
        "notices": [],
        "current_map_md5": "1e43fbf3e70b00f49d88b55dc983b11b",
        "goods_region": null,
        "confidence": 0.5395458302045835,
        "emergency": false,
        "soft_emc": false,
        "odo": 0.0,
        "today_odo": 0.0,
        "containers": [],
        "loadmap_status": 0,
        "task_status": 0,
        "task_type": 0,
        "target_id": "",
        "task_id": "",
        "fork_height": 0.0
    },
    "moveCancelling": false,
    "fh": 0.0,
    "bins": [
        {
            "index": 0,
            "status": "Empty"
        }
    ],
    "noAc": false,
    "cmdStatus": "Idle",
    "withBzOrder": false,
    "orders": [],
    "ka": false,
    "tReady": true,
    "parkDisabled": false,
    "chargeDisabled": false
},
}
```

## Set control rights

Control over the specified robot set can be acquired or released through this interface.

URL

POST /api/fleet/robots/master

Request Message

ChangeMasterReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotNames | Set of robot names | List<String> | Yes |  |
| on | Whether to control | Boolean | No | Default false, true to acquire control, false to release control |

Response Message

See

Request Example

```
### set control
# success response 200
POST http://localhost:5173/api/fleet/robots/master
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq-5173=__admin__; xzz-qyx-5173=XZ9ud1K0Uc4yrz5U15M25ewS;
{
  "sceneId": "45748sdf450DB",
  "robotNames": ["AMB-01", "AMB-02"],
  "on": true
}
```

## Query the current point of the robot

Through this interface, you can know the current position of the robot.

URL

GET /api/fleet/robots/query-point?sceneId=xxx&robotName=yyy

QueryParams

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotName | Robot Name | String | Yes |  |

Request Message

None.

Response Message

RobotPoint

| Field | Description | Type | Remark |
| pointName | Point Name | String |  |
| direction | Direction, unit rad | Double | Range from 0 to 2π |
| x | X coordinate, unit: m | Double |  |
| y | Y coordinate, unit: m | Double |  |

Response Example

```
{
  "pointName": "AP3",
  "direction": 0.12,
  "x": 2.12,
  "y": 3.41
}
```

## Get all current maps of the robot

Retrieve all maps that the target robot may use from the scene.

URL

GET /api/fleet/robots/{sceneId}/maps/{robotName}

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotName | Robot Name | String | Yes |  |

Request Message

None.

Response Message

List<RobotMapNameMd5>

RobotMapNameMd5

| Field | Description | Type | Remark |
| mapName | Map name used by users and interfaces | String |  |
| mapMd5 | Map MD5 | String |  |
| current | The map currently used by the robot | Boolean |  |

Response Example

```
[
  {
    "mapName": "F2_1_1.smap",
    "mapMd5": "1c980cc53c4420a05fa6d4b30e333f41",
    "current": true
  }
  {
    "mapName": "F5.smap",
    "mapMd5": "a6d444200cc53ca05fb30e333f411c98",
    "current": false
  }
]
```

## Clear the robot's errors

Clear the robot's own errors.

URL

POST /api/fleet/robots/{sceneId}/clear-alarm

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

RobotNamesReq

| Field | Description | Type | Required | Remark |
| robotNames | Robot Name List | List<String> | Yes | Robot Name Set |

Response Message

See

Request Example

```
POST http://localhost:5173/api/fleet/robots/6879DAD928161A50EF3C1ADE/clear-alarm
{
  "robotNames": [
    "Box-01"
  ]
}
```

## Set the soft emergency stop status of the robot

Set the robot's soft emergency stop to make the robot stop immediately.

URL

POST /api/fleet/robots/{sceneId}/set-soft-emc

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

SetSoftEmcReq

| Field | Description | Type | Required | Remark |
| robotNames | Robot Name List | List<String> | Yes |  |
| enable | Soft Emergency Stop | Boolean | Yes | true -> Set soft emergency stop / false -> Cancel soft emergency stop |

Response Message

See

Request Example

```
@sceneId = 6870D00B569153590E058D3F
### set robot soft emc
POST http://localhost:5800/api/fleet/robots/{{sceneId}}/set-soft-emc
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
# request body
# set robot Fork-02 of scene 6870D00B569153590E058D3F in soft emc status
{
    "enable": true,
    "robotNames": [
      "Fork-02"
    ]
}
```

## Enable or disable the robot

The robot in the scene can be set to enabled or disabled.

Robots in the disabled state will not appear in the fleet scene unless this robot is enabled again.

URL

POST /api/fleet/robots/{sceneId}/disabled

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

UpdateDisabledReq

| Field | Description | Type | Required | Remark |
| robotNames | Robot Name List | List<String> | Yes |  |
| disabled | Whether to deactivate the robot | Boolean | Yes | true -> Deactivate Robot / false -> Enable Robot |

Response Message

None.

Request Example

```
@sceneId = 6870D00B569153590E058D3F
### enable or disable robot
POST http://localhost:5800/api/fleet/robots/{{sceneId}}/disabled
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
# request body
# disable robot Fork-02 of scene 6870D00B569153590E058D3F
{
    "disabled": true,
    "robotNames": [
      "Fork-02"
    ]
}
```

## Intelligent Recovery

After calling this interface:

1. 1.If the robot is offline, try to reconnect.

1. 2.If the robot does not have control, attempt to acquire it (only when the robot's control is empty).

1. 3.If the robot currently has no order, reset traffic management.

1. 4.If the robot currently has a faulty order, attempt a fault retry.

1. 5.Clear robot alarms regardless of whether the robot has a task or not. (If there is an error, the system will automatically report it again, and the error will not be cleared.)

URL

POST /api/fleet/robots/{sceneId}/auto-recovery

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

RobotNamesReq

| Field | Description | Type | Required | Remark |
| robotNames | List of robot names | List<String> | Yes | The set of names of robots that need to attempt intelligent recovery in the target scene. |

Response Message

See

Request Example

```
@sceneId = 6870D00B569153590E058D3F
### recovery
POST http://localhost:5800/api/fleet/robots/{{sceneId}}/auto-recovery
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
# request body
{
    "robotNames": [
      "Fork-02"
    ]
}
```

## Robot Real-time and Playback Status

Note:

- •Fields of type Double in UiRobotReport will only retain 3 decimal places when passed to the page and during playback. Such as x, y, direction, speed, rotational speed, and coordinates of the locked space

UiRobotReport

| Field | Description | Type | Remark | List Card | on the map | Details | Playback / By default, there are |
| name | Robot Name | String |  | has | has | has |  |
| offDuty | Does not accept orders | Boolean |  | has | None | has |  |
| online | Online | Boolean |  | has | None | has |  |
| disabled | Whether of disabled | Boolean | True means disabled | None | None | has |  |
| mock | Simulation robot | Boolean | True means simulation | None | None | has |  |
| connectMsg | Connection error | Boolean |  | has | None | has | None |
| rTime | Time to obtain the robot report | Date |  | has | None | has |  |
| groupId | ID of the group to which the robot belongs | Int |  | None | None | has |  |
| groupName | Name of the group to which the robot belongs | String |  | has | None | has |  |
| x | X Coordinate | Double | Unit: m | None | None | has |  |
| y | y coordinate | Double | Unit: m | None | None | has |  |
| d | Robot Orientation | Double | Unit: rad | None | None | has |  |
| p | Current Site Name | String |  | None | None | has |  |
| bp | Robot planning starting point | String | The name of the point, which is the planning starting point used when dispatching orders | None | None | has |  |
| v | Velocity, m/s | Double | The linear velocity of the robot in the x-direction of the robot coordinate system, with the unit of m/s, where a positive value indicates forward movement and a negative value indicates backward movement | None | None | has |  |
| rv | Robot angular velocity | Double | Unit: rad/s | None | None | has |  |
| areaId | Location area ID | Int |  | None | None | None |  |
| map | Current map name | String |  | None | None | has |  |
| mapMd5 | Current Map MD5 | Double |  | None | None | has | None |
| ls | Last obtained robot position information | UiRobotStand | This field only exists when the scheduler cannot obtain the robot's position information, indicating the robot's position information last obtained by the scheduler. | None | None | has |  |
| cff | Under fleet Control or Free | Boolean |  | has | None | has |  |
| controller | Name of the control right owner | String |  | has | None | has |  |
| emc | Emergency status | Boolean |  | has | has | has |  |
| sEmc | Soft emergency status | Boolean |  | has | has | has |  |
| blocked | Blockage reported by the robot itself | Boolean |  | has | has | has |  |
| blockedMsg | Reason for Blocking | Int | 查询机器人的被阻挡状态 | has | None | has |  |
| alarms | Robot self-alarm | List<RobotAlarm> |  | has | None | has |  |
| collision | Collision model reported by the robot (robot coordinate system) | Polygon |  | None | None | None |  |
| loads | Robot Cargo Status | List<RobotLoadRelation> |  | has | None | has |  |
| battery | Battery level 0..1 | Double | Value range: 0 to 1 | has | None | has |  |
| charging | Charging | Boolean |  | has | None | has |  |
| c | Position Confidence Level 0..1 | Double | Value range: 0 to 1 | None | None | None |  |
| reloc | Relocation Status | RelocStatus | RelocStatus / Init -> Relocation Initializing / Success -> Relocation Successful / Relocing -> Relocating / Loading -> Map Loading | has | None | has |  |
| to | Today's mileage | Double |  | None | None | has | None |
| navId | ID of the current path navigation | String | The 3066 instruction ID that the robot is currently executing | None | None | has |  |
| navStatus | Current path navigation status | Int | Status of Instruction 3066 being executed by the robot | None | None | has |  |
| moveCancelling | Canceling Status | Boolean | From canceling the traffic management task to the robot coming to a complete stop | None | None | has |  |
| fh | Forklift Fork Height | Double |  | None | None | has |  |
| bins | Storage Bin | List<RobotBin> |  | has | None | has | Yes, but remove containerId |
| noAc | Automatic reconnection has stopped | Boolean | After the number of robot failures exceeds the limit configured in the scene, it will stop automatic reconnection. The default is 5 times. | has | None | None |  |
| cmdStatus | Status of the robot executing the order | RobotExecuteStatus | RobotExecuteStatus / Idle -> Idle / Moving -> Moving / Failed -> Failure | None | has | has |  |
| oFaultMsg | Failure reasons for faulty orders | String |  | has | None |  | None |
| withBzOrder | Executing business order | Boolean |  | has | has | has |  |
| autoOrder | Automatic single number | String |  | has | has | has |  |
| orders | order List | List<String> |  | None | None | has |  |
| faultOrder | order ID with execution failure | String | If there are no failed orders, this field will not be present |  |  |  |  |
| cuOrderId | Current order | String |  | has | has | has |  |
| cuOrderStatus | Status of the order being executed | String | If the order has not been executed, this field will not be available / order Status: / • / ToBeAllocated -> To be assigned / • / Allocated -> Assigned / • / Pending -> At least one step has been executed, but currently no step is being executed / • / Executing -> Currently executing a step / • / Done -> Completed / • / Cancelling -> Cancelling / • / Cancelled -> Cancelled / • / Withdrawing -> In the process of withdrawal | None | None | has |  |
| cuOrderSus | The order being executed has been suspended | Boolean | If the order has not been executed, this field will not be available | None | None | has |  |
| cuOrderContainer | Container number of the order handling currently in progress | String | If the order has not been executed, this field will not be available | None | None | has |  |
| cuStepIndex | Current step index | Int |  | has | has | has |  |
| cuStepLocation | Current step operation point or storage bin | String |  | None | None | None |  |
| op | Current step action | String |  | None | None | has |  |
| targetPoint | Current target point. If there is a traffic management task, take the target point of the traffic management task; otherwise, take the point corresponding to the step | String |  | has | None | has |  |
| ka | The robot is performing a critical action | Boolean |  | None | None | has |  |
| unTravelled | The path to be taken in the future | List<String> |  | None | has | None |  |
| spaces | Apply for space resource information | List<SpaceResource> |  | None | has | None |  |
| tReady | The robot has been initialized in traffic management | Boolean |  | None | None | has |  |
| ttId | Traffic Management Task ID | String |  | None | None | has |  |
| ttStatus | Traffic Management Task Status | TrafficTaskStatus | TrafficTaskStatus, should not be translated / Created / TrafficAccepted / Success / Failed / Cancelled | None | has | has |  |
| bbr | List of other robots blocking the current robot | List<String> |  | None | None | has |  |
| parkDisabled | No Parking | Boolean |  | None | None | has | None |
| chargeDisabled | Charging prohibited | Boolean |  | None | None | has | None |
| raw | Information reported by the robot itself and not processed by the scheduler | EntityValue | The default value is null. / See related content in:Robokit API 1100's Response . | None | None | None | None |

## Get robot IO information

URL

GET /api/fleet/robots/{sceneId}/robot-io/{robotName}

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| robotName | Robot Name | String | Yes |  |

Request Message

None.

Response Message

Map<String,Any>

Response Example

```
{
    "DI": [
        {
            "id": 0,
            "source": "normal",
            "status": false,
            "valid": true
        },
        {
            "id": 1,
            "source": "normal",
            "status": false,
            "valid": true
        },
        {
            "id": 2,
            "source": "normal",
            "status": true,
            "valid": true
        },
        {
            "id": 3,
            "source": "normal",
            "status": false,
            "valid": true
        },
        {
            "id": 4,
            "source": "normal",
            "status": false,
            "valid": true
        },
        {
            "id": 5,
            "source": "normal",
            "status": false,
            "valid": true
        },
        {
            "id": 6,
            "source": "normal",
            "status": true,
            "valid": true
        },
        {
            "id": 7,
            "source": "normal",
            "status": true,
            "valid": true
        },
        {
            "id": 8,
            "source": "normal",
            "status": false,
            "valid": true
        }
    ],
    "DO": [
        {
            "id": 0,
            "source": "normal",
            "status": true
        },
        {
            "id": 1,
            "source": "normal",
            "status": true
        },
        {
            "id": 2,
            "source": "normal",
            "status": true
        },
        {
            "id": 3,
            "source": "normal",
            "status": true
        },
        {
            "id": 4,
            "source": "normal",
            "status": true
        },
        {
            "id": 5,
            "source": "normal",
            "status": true
        },
        {
            "id": 6,
            "source": "normal",
            "status": false
        },
        {
            "id": 7,
            "source": "normal",
            "status": false
        },
        {
            "id": 8,
            "source": "normal",
            "status": true
        },
        {
            "id": 9,
            "source": "normal",
            "status": true
        }
    ]
}
```

## Set whether the robot DI is enabled

URL

POST /api/fleet/robots/{sceneId}/set-di

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

IORequest

| Field | Description | Type | Required | Remark |
| robotName | Robot Name | String | Yes |  |
| id | DI/DO Numbering | Int | Yes |  |
| status | Status | Boolean | Yes | For DI, false = disabled, true = enabled / For DO, true is high level, false is low level |

Response Message

None

Request Example

```
## POST /api/fleet/robots/686B9F0493C942640171108A/set-di
{
    "robotName":"SW600",
    "id":1,
    "status":true
}
```

Response Example

None

## Set the robot DO status

URL

POST /api/fleet/robots/{sceneId}/set-do

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

IORequest

Response Message

None

Request Example

```
## POST /api/fleet/robots/686B9F0493C942640171108A/set-do
{
    "robotName":"SW600",
    "id":2,
    "status":true
}
```

Response Example

None

## Pass-through rbk interface

URL

POST /api/fleet/robots/rbk-request

Request Body

RbkRequestReq

| Field | Description | Type | Required | Remark |
| sceneName | Scene Name | String | Yes |  |
| robotName | Robot Name | String | Yes |  |
| apiNo | The rbk apiNo called | Int | Yes |  |
| reqBody | Request Body | Map<String, Any?> | No | If the called API does not require a request body, it can be omitted |
| timeout | Timeout | Long | No | Default 5S |

Response Message

Response from Rbk

Request Example

```
## POST /api/fleet/robots/rbk-request
{
    "sceneName": "A6",
    "robotName": "AGV-F2-62",
    "apiNo": 4005,
    "reqBody": {
        "nick_name": "M4QuickFleet"
    }
}
```

Response Example

```
{
    "ret_code": 0
}
```

## Reset the robot

URL

POST /api/fleet/orders/reset-robot

Request Message

ResetRobotReq

| Field | Description | Type | Required | Remark |
| sceneName | Scene Name | String | Yes |  |
| robotName | Robot Name | String | Yes |  |

Response Message

None

## Reset all robots

URL

POST /api/fleet/orders/reset-all-robots

Request Message

ResetAllRobotReq

| Field | Description | Type | Required | Remark |
| sceneName | Scene Name | String | Yes |  |

Response Message

| Field | Description | Type | Remark |
| None | Reset Results | Map<String,Any> |  |

## Batch disable/enable Park

URL

POST /api/fleet/robots/{sceneId}/set-park-disabled

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

UpdateDisabledReq

Response Message

None

## Batch disable/enable charge

## Set Robot Third Error

URL

POST /api/fleet/robots/set-third-error

URL Parameter

None

Request Message

SetThirdAlarmReq

| Field | Description | Type | Required | Remark |
| sceneId | scene ID | String | Yes |  |
| robotName | Robot name | String | Yes |  |
| message | Error message | String | Yes |  |

Response message

None

## Set Robot Third Warning

URL

POST /api/fleet/robots/set-third-warning

URL Parameter

None

Request message

SetThirdAlarmReq

| Field | Description | Type | Required | Remark |
| sceneId | scene ID | String | Yes |  |
| robotName | Robot name | String | Yes |  |
| message | Warning message | String | Yes |  |

Response message

None

## Clear Robot Third Error

URL

POST /api/fleet/robots/clear-third-error

URL parameter

None

Request message

ClearThirdAlarmReq

| Field | Description | Type | Required | Remark |
| sceneId | scene ID | String | Yes |  |
| robotName | Robot name | String | Yes |  |

Response message

None

## Clear Robot Third Warning

URL

POST /api/fleet/robots/clear-third-warning

URL parameter

None

Request message

ClearThirdAlarmReq

| Field | Description | Type | Required | Remark |
| sceneId | scene ID | String | Yes |  |
| robotName | Robot name | String | Yes |  |

Response message

None

## WebSocket Get Information of All Robots

action

Fleet3::AllRobotsUiReports::Query

Request Body

SceneIdReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Response Message

content

Map<String, UiRobotReport> The key is the robot name, and the value is the corresponding information

Request Example

```
// sceneId = 694D03830D671D3C27AAA453
// query all robot information
WebSocket ws://localhost:5800/wsm
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
// request body
// query all robot information of scene 694D03830D671D3C27AAA453
{
  "id": "test-001",
  "action": "Fleet3::AllRobotsUiReports::Query",
  "content": "{\"sceneId\": \"694D03830D671D3C27AAA453\"}"
}
```

Response Example

```
{
    "action": "Fleet3::AllRobotsUiReports::Query::Reply",
    "content": "{\"SW500-18\":{\"name\":\"SW500-18\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.240+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-45.86152,\"y\":50.35703,\"d\":4.711,\"p\":\"AP845\",\"bp\":\"AP845\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.7811,\"reloc\":\"Success\",\"to\":5.619630000000002,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"ttId\":\"6965DD2872E02B598D8B0FED\",\"ttStatus\":\"Success\",\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-07\":{\"name\":\"SW500-07\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.186+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-67.293,\"y\":12.27,\"d\":0.0,\"p\":\"LM1250\",\"bp\":\"LM1250\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.53444,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-17\":{\"name\":\"SW500-17\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:42.756+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-49.637,\"y\":51.942,\"d\":0.0,\"p\":\"LM734\",\"bp\":\"LM734\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.70595,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-06\":{\"name\":\"SW500-06\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.518+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-58.879,\"y\":73.626,\"d\":-1.5708,\"p\":\"LM1023\",\"bp\":\"LM1023\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.66655,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-16\":{\"name\":\"SW500-16\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.551+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-63.728,\"y\":31.892,\"d\":1.5708,\"p\":\"LM644\",\"bp\":\"LM644\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.67439,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-05\":{\"name\":\"SW500-05\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.419+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-19.197,\"y\":41.304,\"d\":0.0,\"p\":\"PP885\",\"bp\":\"PP885\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.58792,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-15\":{\"name\":\"SW500-15\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.347+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-56.573,\"y\":-12.886,\"d\":0.0,\"p\":\"LM428\",\"bp\":\"LM428\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.50191,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-04\":{\"name\":\"SW500-04\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.545+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":24.956,\"y\":3.271,\"d\":1.5708,\"p\":\"LM51\",\"bp\":\"LM51\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.76633,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-09\":{\"name\":\"SW500-09\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.349+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":26.631,\"y\":33.363,\"d\":1.5708,\"p\":\"LM775\",\"bp\":\"LM775\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.70089,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-19\":{\"name\":\"SW500-19\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.379+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-34.4,\"y\":-17.336,\"d\":0.0,\"p\":\"LM562\",\"bp\":\"LM562\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.53689,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-08\":{\"name\":\"SW500-08\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.523+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-45.95,\"y\":31.892,\"d\":1.5708,\"p\":\"LM83\",\"bp\":\"LM83\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.78623,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-21\":{\"name\":\"SW500-21\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.347+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-25.285,\"y\":-40.894,\"d\":-3.14159,\"p\":\"LM246\",\"bp\":\"LM246\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.62396,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-10\":{\"name\":\"SW500-10\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.301+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-9.271,\"y\":3.941,\"d\":-3.14159,\"p\":\"PP975\",\"bp\":\"PP975\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.61545,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-20\":{\"name\":\"SW500-20\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.363+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-9.584,\"y\":60.179,\"d\":1.5708,\"p\":\"LM1094\",\"bp\":\"LM1094\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.62669,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-03\":{\"name\":\"SW500-03\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.371+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-46.141,\"y\":59.499,\"d\":-3.14159,\"p\":\"LM128\",\"bp\":\"LM128\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.70497,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-14\":{\"name\":\"SW500-14\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.194+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-7.869,\"y\":-3.283,\"d\":-1.56359,\"p\":\"LM1124\",\"bp\":\"LM1124\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.58499,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-02\":{\"name\":\"SW500-02\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:42.955+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-51.077,\"y\":87.603,\"d\":1.5708,\"p\":\"LM1055\",\"bp\":\"LM1055\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.75264,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-13\":{\"name\":\"SW500-13\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.711+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-68.509,\"y\":89.152,\"d\":-1.5708,\"p\":\"LM978\",\"bp\":\"LM978\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.52046,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-01\":{\"name\":\"SW500-01\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.186+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-72.339,\"y\":81.91,\"d\":1.5708,\"p\":\"LM817\",\"bp\":\"LM817\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.87071,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-12\":{\"name\":\"SW500-12\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.347+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-63.728,\"y\":33.363,\"d\":1.5708,\"p\":\"LM699\",\"bp\":\"LM699\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.74238,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-22\":{\"name\":\"SW500-22\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.458+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-11.171,\"y\":7.326,\"d\":0.0,\"p\":\"LM558\",\"bp\":\"LM558\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.76208,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-11\":{\"name\":\"SW500-11\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T08:32:43.529+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-26.79,\"y\":-15.268,\"d\":-1.5708,\"p\":\"LM302\",\"bp\":\"LM302\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.53712,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false}}",
    "id": "",
    "replyToId": "test-001",
    "userIds": null
}
```

## WebSocket Get All Robot Positions

action

Fleet3::RobotsPositionOnly::Query

Request Body

SceneIdReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Response Message

content

RobotsPosition

| Field | Description | Type | Remark |
| robots | Robot position information | Map<String, RobotPositionOnly> |  |
| replyTimestamp | Time of Returned Data | Date |  |

RobotPositionOnly

| Field | Description | Type | Remark |
| x | Robot position x-coordinate | Double |  |
| y | Robot position y-coordinate | Double |  |
| d | Robot front orientation | Doucle | Unit: rad, range: 0 to 2π |
| loads | Goods Shape | List<RobotLoadRelation> |  |
| targetPoint | Target Point | String |  |
| travelled | Set of points already traversed | List<String> |  |
| unTravelled | Set of non-traveled points | List<String> |  |
| spaces | Occupies space resources | List<SpaceResource> |  |

Request Example

```
// sceneId = 694D03830D671D3C27AAA453
// query all robot positions
WebSocket ws://localhost:5800/wsm
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
// request body
// query all robot positions of scene 694D03830D671D3C27AAA453
{
  "id": "test-001",
  "action": "Fleet3::RobotsPositionOnly::Query",
  "content": "{\"sceneId\": \"694D03830D671D3C27AAA453\"}"
}
```

Response Example

```
{
    "action": "Fleet3::RobotsPositionOnly::Query::Reply",
    "content": "{\"robots\":{\"SW500-18\":{\"x\":-45.86152,\"y\":50.35703,\"d\":4.711},\"SW500-07\":{\"x\":-67.293,\"y\":12.27,\"d\":0.0},\"SW500-17\":{\"x\":-49.637,\"y\":51.942,\"d\":0.0},\"SW500-06\":{\"x\":-58.879,\"y\":73.626,\"d\":-1.5708},\"SW500-16\":{\"x\":-63.728,\"y\":31.892,\"d\":1.5708},\"SW500-05\":{\"x\":-19.197,\"y\":41.304,\"d\":0.0},\"SW500-15\":{\"x\":-56.573,\"y\":-12.886,\"d\":0.0},\"SW500-04\":{\"x\":24.956,\"y\":3.271,\"d\":1.5708},\"SW500-09\":{\"x\":26.631,\"y\":33.363,\"d\":1.5708},\"SW500-19\":{\"x\":-34.4,\"y\":-17.336,\"d\":0.0},\"SW500-08\":{\"x\":-45.95,\"y\":31.892,\"d\":1.5708},\"SW500-21\":{\"x\":-25.285,\"y\":-40.894,\"d\":-3.14159},\"SW500-10\":{\"x\":-9.271,\"y\":3.941,\"d\":-3.14159},\"SW500-20\":{\"x\":-9.584,\"y\":60.179,\"d\":1.5708},\"SW500-03\":{\"x\":-46.141,\"y\":59.499,\"d\":-3.14159},\"SW500-14\":{\"x\":-7.869,\"y\":-3.283,\"d\":-1.56359},\"SW500-02\":{\"x\":-51.077,\"y\":87.603,\"d\":1.5708},\"SW500-13\":{\"x\":-68.509,\"y\":89.152,\"d\":-1.5708},\"SW500-01\":{\"x\":-72.339,\"y\":81.91,\"d\":1.5708},\"SW500-12\":{\"x\":-63.728,\"y\":33.363,\"d\":1.5708},\"SW500-22\":{\"x\":-11.171,\"y\":7.326,\"d\":0.0},\"SW500-11\":{\"x\":-26.79,\"y\":-15.268,\"d\":-1.5708}},\"replyTimestamp\":1768294473755}",
    "id": "",
    "replyToId": "test-001",
    "userIds": null
}
```

# scene

## Create a scene

URL

POST /api/fleet/scenes/create

Request Message

CreateSceneReq

| Field | Description | Type | Required | Remark |
| name | Scene Name | String | Yes |  |

Response Message

| Field | Description | Type | Remark |
| id | Scene ID | String |  |

## Batch delete scenes

URL

POST /api/fleet/scenes/remove

Request Message

IdsReq

| Field | Description | Type | Required | Remark |
| ids | Scene ID List | List<String> | Yes |  |

Response Message

None

## Disable/Enable Scene

URL

POST /api/fleet/scenes/{sceneId}/disable

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

DisableReq

| Field | Description | Type | Required | Remark |
| disabled | Disable or not | Boolean | Yes |  |

Response Message

None

## Get Scene List

URL

GET /api/fleet/scenes/list

Request Message

None

Response Message

| Field | Description | Type | Remark |
| None | Scene List | List<SceneDigest> |  |

SceneDigest

| Field | Description | Type | Remark |
| id | Scene ID | String |  |
| name | Scene Name | String |  |
| disabled | Disable or not | Boolean |  |
| version | Version | Long |  |
| displayOrder | Display Order | Int |  |
| lastModifiedOn | Last Modified Time | Date |  |

## Update Scene Configuration

URL

POST /api/fleet/scenes/{sceneId}/config/patch

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Request Message

SceneConfigAll

Response Message

None

## Query real-time data of the scene by Websocket

Request action

WebSocket Fleet::Scene::Query

For versions 6.0.0 and above, action is changed to

WebSocket Fleet::Scene

Request Message

DevQueryReq

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |
| excluded | Unnecessary attributes | Set<String> |  |  |
| withRawReport | Requires the original message of the robot. Deprecated | Boolean |  | Do not pass true. If you pass true, M4 will not return the original message either |
| orderQueryType | Query the type of the order | OrderQueryType |  | AllOrders -> All orders / NoFinishedOrders -> Unfinished orders / FaultOrders -> Failed orders |

Respond to action

WebSocket Fleet::Scene::Reply

Response Message

| Field | Description | Type | Remark |
| status | Scene Status | SceneStatus | Disabled -> Disabled / Initializing -> Initializing / Initialized -> Initialized / Disposed -> Disposed |
| robots | Robot Status | Map<String, UiRobotReport> |  |
| orders | order, affected by query conditions | List<EntityValue> |  |
| goingCount | Number of ongoing orders | Long |  |
| faultCount | Number of failed orders | Long |  |
| ordersRecords | order Status | Map<String, OrderRuntimeRecord> |  |
| dispatchProfile | Dispatch Performance Tracking | DispatchProfile |  |
| trafficDebug | Traffic Management Debug Data | Object | Ignore it |
| sceneConfig | Scene Configuration | SceneConfig |  |
| trafficConditions | Traffic Conditions | Map<String, Int> | Only return paths with congestion greater than 0 / Path key -> Congestion degree. |
| keepOrderNum | Number of orders maintained by random order placement | Int |  |
| randomOrdersOn | Whether to enable random order issuance | Boolean |  |
| replayOrdersStop | order Replay | Boolean |  |
| doors | Real-time status of all doors | Map<String, UiDoorReport> |  |
| lifts | Status of all elevators | Map<String, UiLiftReport> |  |
| replyTimestamp | Time of Information Acquisition | Date |  |

OrderRuntimeRecord

| Field | Description | Type | Remark |
| orderId | order ID | String |  |
| status | order Status | OrderStatus |  |
| allocationReject | Reasons why this order cannot be assigned | RejectReason |  |
| executionReject | Reasons why this order cannot be executed | RejectReason |  |
| createdOn | Creation Time | Date |  |

SceneConfig

| Field | Description | Type | Remark |
| robot | Robot Configuration | SceneConfigSection<ScRobot> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| dispatch | Dispatch Configuration | SceneConfigSection<ScDispatch> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| traffic | Traffic Management Configuration | SceneConfigSection<ScTraffic> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| tp1 | Traffic Management Strategy tp1 Configuration | SceneConfigSection<ScTp1> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| tp2 | Traffic Management Strategy tp2 Configuration | SceneConfigSection<ScTp2> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| charge | Charging Configuration | SceneConfigSection<ScCharge> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| parkPoints | Docking Point Configuration | SceneConfigSection<ScPoints> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| chargePoints | Charging Point Configuration | SceneConfigSection<ScPoints> | It is represented as a Map, with the key fixed as the string "policies" and the value list representing multiple customized policies |
| unloadExHandler | Drop off exception configuration | ScUnloadExHandler |  |
| unloadExEnabled | Whether to enable drop off exception handling | Boolean | True indicates enabled |
| cpnEnabled | Whether to enable optical communication | Boolean | True indicates enabled |
| cpnDispatchPeriod | Optical Communication Dispatch Cycle | Long |  |
| selectConfig | Batch Selection Configuration | String |  |

ScRobot

| Field | Description | Type | Remark |
| robotStateFetchDelay | Robot status acquisition interval | Long | Unit: ms |
| robotStateFailureNumToAutoConnect | Multiple consecutive read failures, automatic reconnection | Int | Read the status of a robot. If the number of consecutive failures exceeds this value, the current connection will be disconnected and reconnected |
| robotStateErrorToAutoReconnectMax | How many times at most for automatic reconnection | Int | Automatically reconnect if continuous read fails. If continuous reconnection fails N times, automatic reconnection will be abandoned, and the interface will prompt for manual intervention to reconnect manually |
| noOpLog | Close operation records | Boolean | True means off |
| opLogKeepDays | Retention days for operation records | Int | Automatically clean up earlier operation records after exceeding |
| noRbkMsgLog | Do not record messages with the robot | Boolean | True means not recording |
| disconnectIfRequestTimeout | Whether to disconnect if the request times out | Boolean | True means disconnected |
| onPointOrPathDist | Precision at a point or on a path | Double | Unit: m. When the distance between the robot's position and a nearby point/path is less than this value, it is assumed that the robot is on this point/path |
| returnToPointOrPathDist | Return path accuracy | Double | When the accuracy cannot be trusted to reach a point/path, use this value as the point/path screening range, and select the point/path closest to the robot within this range |
| stopRobotsIfDoorException | During the door passage, does a door malfunction cause the robot to make an emergency stop? | Boolean | True means emergency stop is required |
| stillCheckEnabled | Whether to enable stillness detection | Boolean | True means on |
| stillVec | Stationary speed threshold | Double | Unit: m/s, robot speed less than this value is considered stationary |
| stillAngularVec | Static angular velocity threshold | Double | Unit: rad/s. The robot is considered stationary when its angular velocity is less than this value. |
| forceArrivePointAfterCancel | Whether to force the robot to reach the point after canceling the task | Boolean | True means forced, which means to let the robot complete the already issued path before canceling the task |
| robotBrakeDistance | braking distance | Double | Unit: m, used to determine how much spatial resources within a certain distance need to be retained when canceling navigation |
| switchMapConditionRetryNum | Maximum number of retries for abnormal map state switching | Long | When the robot's state does not meet the conditions for switching maps (such as disconnection, loss of control, etc.), the maximum number of allowed retries; the retry interval is 3s |

ScDispatch

| Field | Description | Type | Remark |
| dispatchMethod | Order Assignment Strategy | DispatchMethod | There are 2 enumerated values: / • / KM / • / Greedy |
| dispatchSort | Order Dispatch Sorting | List<String> |  |
| dispatchAcceptableTimeout | The maximum allowed waiting time for order dispatch, after which priority will be given for processing | Long | Unit s |
| withdrawnMinCost | Redistribute the cost difference threshold for orders | Double |  |
| parkingPaused | Suspended Docking | Boolean | True means pause |
| chargingPaused | Pause charging | Boolean | True means pause |
| parkingCollisionCheckMode | Docking Charging Collision Detection Mode | CollisionCheckMode | Currently, there are only 2 enumeration values: / • / None / • / TargetPoint -> Only consider the final position |
| noReallocation | Do not reassign the order | Boolean | True means no reallocation |
| robotPlanPausedOnSelfReportErrorOrFatal | When the robot reports an Error or Fatal error, pause the robot's order dispatch | Boolean | True means pause |
| notCancelRobot | When canceling a order step that is being executed, do not send a cancellation to the robot | Boolean | True means not to cancel |
| inPlaceWaitSec | Waiting time in place | Double | Unit s |
| inPlaceWaitDistanceThreshold | Order acceptance distance threshold | Double | Path Distance |
| parkIdleTime | Idle time before generating docking tasks | Int | Unit s |

ScTraffic

| Field | Description | Type | Remark |
| trafficMethod | Traffic Management Strategy | TrafficMethod | There are 2 enumerated values: / • / Distributed / • / Venus |
| trafficPlanPaused | Suspend traffic management planning | Boolean |  |
| trafficPlanPausedOnFailedPlan | Planning failed, paused, continue planning | Boolean |  |
| trafficDevConfigStr | Advanced Traffic Management Configuration | String |  |
| pathReleaseMinDistance | Minimum delivery distance | Double | Unit: m |
| mapResEnvPointCloudEnabled | Enable environmental point cloud | Boolean | True indicates enabled |
| mapResProhibitedLineEnabled | Enable no-entry line | Boolean | True indicates enabled |
| mapResProhibitedZoneEnabled | Enable No-Go Zone | Boolean | True indicates enabled |

ScTp1

| Field | Description | Type | Remark |
| linkMinDistance | Deadlock Loop Push Minimum Distance | Double |  |
| linkMaxDistance | Maximum distance of deadlock loop push | Double |  |
| reverseDeadlock | Reverse Unlock | Boolean | True indicates permission |
| enablePrevent | Whether to enable deadlock prevention | Boolean | True indicates enabled |
| preRotate | Preceding circle applies simultaneously | Boolean | True indicates applying simultaneously |
| enableMapf | Whether to enable global planning | Boolean | True indicates enabled |
| mapfType | Global planning algorithm strategy | String | There is a valid value: / • / default |
| enableDetour | Enable detour | Boolean | True indicates permission |
| detourType | Detour Strategy | String | There are 2 valid values: / • / auto / • / manual |
| enableDynamicBalancingStrategy | Dynamic Equilibrium Strategy | Boolean | True indicates enabled |

ScTp2

| Field | Description | Type | Remark |
| cbsHighW | Bounded optimal parameters solved for all robots | Double | This parameter can limit the cost of the paths of all robots being solved to no more than a certain multiple of the optimal solution. In many cases, it is not necessary to obtain the best path planning; being good enough suffices. |
| cbsLowW | Bounded optimal parameters for the solution of a single robot | Double | This parameter can limit the cost of the path for a single robot being solved to no more than a certain multiple of the optimal solution. For example, if this parameter is set to 1.5, it means that the cost of the solved path is limited to no more than 1.5 times the theoretical optimal solution. |

ScCharge

| Field | Description | Type | Remark |
| chargeOnly | Strong charging battery level | Double | When the battery level drops below chargeOnly, the robot will not accept regular orders, but instead go directly to charge. It will charge at least until reaching chargeOk, and then release the forced charging state. |
| chargeNeed | Rechargeable battery level | Double | When the battery level drops below chargeNeed, the robot will generate a charging task and can accept ordinary orders while charging |
| chargeOk | OK Battery Level | Double | When the robot is in forced charging mode due to low battery level, it must charge to at least this battery level before it can accept orders; in non-forced charging mode, it can accept orders before reaching this battery level. After reaching a battery level higher than this, the robot can accept regular delivery orders, and after completing them, it will go to the docking point instead of the charging point. |
| chargeFull | Full battery level | Double | After the battery level exceeds chargeFull, the robot generates a docking order and leaves the charging point |
| minChargingTime | Minimum charging time | Int | Unit s |
| idleTime | Idle time before generating a charging task | Int | Unit s |
| maintainCharge | Start maintenance charging | Boolean | True means on |
| maintenanceChargeMode | Maintenance charging mode | MaintenanceChargeMode | There are 3 enumerated values: / • / TimeBased -> Time Cycle / • / CycleBased -> Battery Cycle Count / • / ScriptBased -> Script Customization |
| maintenanceTimePeriodDays | Time period mode, triggered once every N days | Int | Only TimeBased is effective |
| maintenanceBatteryCycleCount | Battery cycle count mode, cycling once every N cycles | Int | Only CycleBased is effective |
| maintenanceScriptFunction | Script customization mode, script function name | String | Only ScriptBased takes effect |
| maintenanceTargetSoc | Maintenance charging target battery level | Double | Range 0 to 100 |
| maintenanceHoldMinutes | Duration of continuous charging after full charge | Int | Unit: minute |
| chargeStartTimeout | Charging start timeout | Long | Unit: seconds. If the time elapsed from the completion of the charging order to the start of reporting charging exceeds this configuration, exit and return to the charging point. |
| chargeNavRetryTimes | Retry count for charging path navigation failure | Int | Default 5 times |

ScPoint

| Field | Description | Type | Remark |
| points | Point List | List<String> |  |

ScUnloadExHandler

| Field | Description | Type | Remark |
| mode | mode | UnloadExHandlerMode | There are 3 enumerated values: / • / SendBack -> Return to the original storage bin / • / SendToDistricts -> Send to the specified storage bin / • / ManualAssign -> Manually Select Storage Bin |
| binQuery | Matching Method | ComplexQuery |  |
| sort | Filter Range | String | Multiple, comma-separated |
| extraRules | Additional Customized Strategy | List |  |

UiLiftReport

| Field | Description | Type | List Card | on the map | Details | Remark |
| id | Elevator ID | Int | None | None | has |  |
| name | Name | String | None |  | has |  |
| disabled | Disable | Boolean | None |  | has |  |
| mock | Simulation | Boolean |  |  |  |  |
| online | Online | Boolean | None |  | has |  |
| ut | Last Update Time | Date | None | None |  |  |
| auto | Automatic Mode | Boolean | None |  |  |  |
| fault | fault | Boolean | None |  |  |  |
| faultMsg | Fault Information | String | None |  |  |  |
| ca | Current Floor ID | Int | None |  |  |  |
| ta | Target Floor ID | Int | None |  |  |  |
| ds | Status of elevator door | List<LiftDoorStatus> | None |  |  | Unknown -> Door status unknown / Closed -> Door is closed / Closing -> Door is closing / Opening -> Door is opening / Opened -> Door is open |
| people | Is there anyone in the elevator? | Boolean | None |  |  |  |
| ur | Robots currently using the elevator | String |  |  |  |  |
| q | Robots planning to use the elevator | List<String> |  |  |  |  |

UiDoorReport

| Field | Description | Type | List Card | on the map | Details | Remark |
| id | Door ID | Int |  |  |  |  |
| name | Name | String |  |  |  |  |
| disabled | Disable | Boolean |  |  |  |  |
| mock | Simulation | Boolean |  |  |  |  |
| online | Online | Boolean |  |  |  |  |
| ut | Last Update Time | Date |  |  |  |  |
| status | Door Status | DoorMainStatus |  |  |  | Unknown -> Door status unknown / Closed -> Door is closed / Closing -> Door is closing / Opening -> Door is opening / Opened -> Door is open |
| fault | fault | Boolean |  |  |  |  |
| faultMsg | Fault Information | String |  |  |  |  |
| openRobots | List of Door-Opening Robots | List<String> |  |  |  |  |
| keepOpen | Keep the door open | Boolean |  |  |  |  |

Request Example

```
// sceneId = 694D03830D671D3C27AAA453
// query scene real-time data
WebSocket ws://localhost:5800/wsm
Content-Type: application/json
xyy-app-id: m4
xyy-app-key: seer1234
// request body
// query real-time data of scene 694D03830D671D3C27AAA453
{
  "id": "test-001",
  "action": "Fleet3::Scene",
  "content": "{\"sceneId\": \"694D03830D671D3C27AAA453\"}"
}
```

Response Example

```
{
    "action": "Fleet::Scene::Reply",
    "content": "{\"status\":\"Initialized\",\"robots\":{\"SW500-18\":{\"name\":\"SW500-18\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.652+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-45.86152,\"y\":50.35703,\"d\":4.711,\"p\":\"AP845\",\"bp\":\"AP845\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.8564,\"reloc\":\"Success\",\"to\":5.619630000000002,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"ttId\":\"6965DD2872E02B598D8B0FED\",\"ttStatus\":\"Success\",\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-07\":{\"name\":\"SW500-07\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.994+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-67.293,\"y\":12.27,\"d\":0.0,\"p\":\"LM1250\",\"bp\":\"LM1250\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.83332,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-17\":{\"name\":\"SW500-17\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.864+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-49.637,\"y\":51.942,\"d\":0.0,\"p\":\"LM734\",\"bp\":\"LM734\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.76215,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-06\":{\"name\":\"SW500-06\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.773+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-58.879,\"y\":73.626,\"d\":-1.5708,\"p\":\"LM1023\",\"bp\":\"LM1023\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.72257,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-16\":{\"name\":\"SW500-16\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.543+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-63.728,\"y\":31.892,\"d\":1.5708,\"p\":\"LM644\",\"bp\":\"LM644\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.60189,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-05\":{\"name\":\"SW500-05\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.547+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-19.197,\"y\":41.304,\"d\":0.0,\"p\":\"PP885\",\"bp\":\"PP885\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.50488,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-15\":{\"name\":\"SW500-15\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:49.018+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-56.573,\"y\":-12.886,\"d\":0.0,\"p\":\"LM428\",\"bp\":\"LM428\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.56799,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-04\":{\"name\":\"SW500-04\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.895+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":24.956,\"y\":3.271,\"d\":1.5708,\"p\":\"LM51\",\"bp\":\"LM51\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.75814,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-09\":{\"name\":\"SW500-09\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.424+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":26.631,\"y\":33.363,\"d\":1.5708,\"p\":\"LM775\",\"bp\":\"LM775\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.79549,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-19\":{\"name\":\"SW500-19\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.608+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-34.4,\"y\":-17.336,\"d\":0.0,\"p\":\"LM562\",\"bp\":\"LM562\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.86891,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-08\":{\"name\":\"SW500-08\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:49.053+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-45.95,\"y\":31.892,\"d\":1.5708,\"p\":\"LM83\",\"bp\":\"LM83\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.87796,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-21\":{\"name\":\"SW500-21\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.940+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-25.285,\"y\":-40.894,\"d\":-3.14159,\"p\":\"LM246\",\"bp\":\"LM246\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.74451,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-10\":{\"name\":\"SW500-10\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.422+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-9.271,\"y\":3.941,\"d\":-3.14159,\"p\":\"PP975\",\"bp\":\"PP975\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.64406,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-20\":{\"name\":\"SW500-20\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.891+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-9.584,\"y\":60.179,\"d\":1.5708,\"p\":\"LM1094\",\"bp\":\"LM1094\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.66712,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-03\":{\"name\":\"SW500-03\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.084+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-46.141,\"y\":59.499,\"d\":-3.14159,\"p\":\"LM128\",\"bp\":\"LM128\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.77967,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-14\":{\"name\":\"SW500-14\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.950+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-7.869,\"y\":-3.283,\"d\":-1.56359,\"p\":\"LM1124\",\"bp\":\"LM1124\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.82327,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-02\":{\"name\":\"SW500-02\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.934+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-51.077,\"y\":87.603,\"d\":1.5708,\"p\":\"LM1055\",\"bp\":\"LM1055\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.54918,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-13\":{\"name\":\"SW500-13\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.680+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-68.509,\"y\":89.152,\"d\":-1.5708,\"p\":\"LM978\",\"bp\":\"LM978\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.64429,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-01\":{\"name\":\"SW500-01\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.884+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-72.339,\"y\":81.91,\"d\":1.5708,\"p\":\"LM817\",\"bp\":\"LM817\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.58505,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-12\":{\"name\":\"SW500-12\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.854+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-63.728,\"y\":33.363,\"d\":1.5708,\"p\":\"LM699\",\"bp\":\"LM699\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.77517,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-22\":{\"name\":\"SW500-22\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.555+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-11.171,\"y\":7.326,\"d\":0.0,\"p\":\"LM558\",\"bp\":\"LM558\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.5703,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false},\"SW500-11\":{\"name\":\"SW500-11\",\"offDuty\":false,\"online\":true,\"disabled\":false,\"mock\":true,\"rTime\":\"2026-01-13T09:27:48.951+00:00\",\"groupId\":0,\"groupName\":\"RobotGroup-1\",\"x\":-26.79,\"y\":-15.268,\"d\":-1.5708,\"p\":\"LM302\",\"bp\":\"LM302\",\"v\":0.0,\"rv\":0.0,\"areaId\":0,\"map\":\"PHILIPS-2F(11-17).smap\",\"mapMd5\":\"1e43fbf3e70b00f49d88b55dc983b11b\",\"cff\":true,\"controller\":\"M4QuickFleet\",\"emc\":false,\"sEmc\":false,\"blocked\":false,\"alarms\":[],\"collision\":{\"points\":[{\"x\":-0.455,\"y\":0.365},{\"x\":0.455,\"y\":0.365},{\"x\":0.455,\"y\":-0.365},{\"x\":-0.455,\"y\":-0.365}],\"type\":\"Other\",\"ignoreRobotSafeDist\":null,\"ignoreLoadSafeDist\":null,\"empty\":false},\"battery\":1.0,\"charging\":false,\"c\":0.85401,\"reloc\":\"Success\",\"to\":0.0,\"moveCancelling\":false,\"fh\":0.0,\"bins\":[{\"index\":0,\"status\":\"Empty\"}],\"noAc\":false,\"cmdStatus\":\"Idle\",\"withBzOrder\":false,\"orders\":[],\"ka\":false,\"tReady\":true,\"parkDisabled\":false,\"chargeDisabled\":false}},\"orders\":[{\"unloadDuration\":null,\"robotAllocatedOn\":\"2026-01-13T05:50:31.000+00:00\",\"executingTime\":14.633,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-13T05:50:30.000+00:00\",\"estimateFinishDuration\":\"6.0\",\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-13T05:50:45.000+00:00\",\"expectedRobotNames\":[\"SW500-18\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-18\",\"modifiedBy\":null,\"id\":\"TO20260113-000001\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":4.924,\"kind\":\"Business\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":5.62,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":5,\"processingTime\":15.507,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-13T05:50:45.000+00:00\",\"createdBy\":\"__admin__\",\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"AP845\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":\"2026-01-06T08:54:12.000+00:00\",\"executingTime\":77.635,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:54:12.000+00:00\",\"estimateFinishDuration\":\"91.0\",\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:55:30.000+00:00\",\"expectedRobotNames\":[\"SW500-09\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-09\",\"modifiedBy\":null,\"id\":\"TO20260106-000100\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":0.372,\"kind\":\"Business\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":18.367,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":5,\"processingTime\":77.66,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:55:30.000+00:00\",\"createdBy\":\"dyb\",\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"AP1130\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":null,\"executingTime\":0.0,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:51:38.000+00:00\",\"estimateFinishDuration\":null,\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:51:54.000+00:00\",\"expectedRobotNames\":[\"SW500-21\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-21\",\"modifiedBy\":null,\"id\":\"TO20260106-000099A\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":2.01,\"kind\":\"IdleAvoid\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":null,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":4,\"processingTime\":16.373,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:51:54.000+00:00\",\"createdBy\":null,\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"LM782\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":\"2026-01-06T08:51:19.000+00:00\",\"executingTime\":126.179,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:51:18.000+00:00\",\"estimateFinishDuration\":\"121.0\",\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:53:25.000+00:00\",\"expectedRobotNames\":[\"SW500-09\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-09\",\"modifiedBy\":null,\"id\":\"TO20260106-000098\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":5.577,\"kind\":\"Business\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":57.231,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":5,\"processingTime\":127.488,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:53:25.000+00:00\",\"createdBy\":\"dyb\",\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"AP2505\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":null,\"executingTime\":0.0,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:35:37.000+00:00\",\"estimateFinishDuration\":null,\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:35:43.000+00:00\",\"expectedRobotNames\":[\"SW500-09\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-09\",\"modifiedBy\":null,\"id\":\"TO20260106-000097A\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":2.488,\"kind\":\"IdleAvoid\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":null,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":4,\"processingTime\":5.68,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:35:43.000+00:00\",\"createdBy\":null,\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"LM595\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":null,\"executingTime\":0.0,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:35:36.000+00:00\",\"estimateFinishDuration\":null,\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:35:53.000+00:00\",\"expectedRobotNames\":[\"SW500-22\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-22\",\"modifiedBy\":null,\"id\":\"TO20260106-000096A\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":2.615,\"kind\":\"IdleAvoid\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":null,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":4,\"processingTime\":16.729,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:35:53.000+00:00\",\"createdBy\":null,\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"LM78\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"},{\"unloadDuration\":null,\"robotAllocatedOn\":\"2026-01-06T08:34:36.000+00:00\",\"executingTime\":164.708,\"oldRobots\":[],\"unloadPoint\":null,\"createdOn\":\"2026-01-06T08:34:36.000+00:00\",\"estimateFinishDuration\":\"158.0\",\"expectedRobotGroups\":[],\"stepFixed\":true,\"loaded\":false,\"taskBatch\":null,\"modifiedOn\":\"2026-01-06T08:37:20.000+00:00\",\"expectedRobotNames\":[\"SW500-20\"],\"loadDuration\":null,\"failureNum\":0,\"sceneId\":\"694D03830D671D3C27AAA453\",\"actualRobotName\":\"SW500-20\",\"modifiedBy\":null,\"id\":\"TO20260106-000095\",\"containerId\":null,\"doneStepIndex\":0,\"waitExecuteDuration\":3.192,\"kind\":\"Business\",\"sceneName\":\"多楼层\",\"fault\":false,\"dispatchCost\":116.659,\"externalId\":null,\"containerDir\":null,\"priority\":0,\"version\":5,\"processingTime\":164.753,\"suspended\":false,\"tags\":null,\"faultReason\":null,\"faultDuration\":null,\"unloaded\":false,\"doneOn\":\"2026-01-06T08:37:20.000+00:00\",\"createdBy\":\"dyb\",\"loadPoint\":null,\"stepNum\":1,\"keyLocations\":[\"AP2504\"],\"currentStepIndex\":0,\"ro\":null,\"containerTypeName\":null,\"status\":\"Done\"}],\"goingCount\":0,\"faultCount\":0,\"ordersRecords\":{},\"dispatchProfile\":{\"loop\":14473,\"ordersPass\":0,\"workableRobotsNum\":22,\"preNum\":0,\"withdrawnNum\":0,\"allocationNum\":0,\"timeCost\":1},\"trafficDebug\":{\"timestamp\":\"2026-01-13T09:27:49.100+00:00\",\"adgAreas\":{\"0\":{\"areaId\":0,\"adgNodes\":{},\"finishedAdgNodes\":[\"SW500-18#4\",\"SW500-18#0\",\"SW500-18#1\",\"SW500-18#2\",\"SW500-18#3\"]}}},\"externalMapRes\":[],\"sceneConfig\":{\"robot\":{\"policies\":[{\"id\":\"FE773B8077C749D88841BFDE34508383\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"robotStateFetchDelay\":500,\"robotStateFailureNumToAutoConnect\":10,\"robotStateErrorToAutoReconnectMax\":-1,\"noOpLog\":false,\"opLogKeepDays\":5,\"noRbkMsgLog\":false,\"disconnectIfRequestTimeout\":true,\"onPointOrPathDist\":0.04,\"returnToPointOrPathDist\":0.3,\"stopRobotsIfDoorException\":false,\"stillCheckEnabled\":false,\"stillVec\":0.02,\"stillAngularVec\":0.03491,\"forceArrivePointAfterCancel\":false,\"robotBrakeDistance\":2.0,\"switchMapConditionRetryNum\":10}}]},\"dispatch\":{\"policies\":[{\"id\":\"FC2EAD59E68C427C9AEFAB1ED1739C6B\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"dispatchMethod\":\"Greedy\",\"dispatchSort\":[],\"dispatchAcceptableTimeout\":600,\"withdrawnMinCost\":null,\"parkingPaused\":true,\"chargingPaused\":false,\"parkingCollisionCheckMode\":\"None\",\"noReallocation\":false,\"robotPlanPausedOnSelfReportErrorOrFatal\":null,\"notCancelRobot\":false,\"inPlaceWaitSec\":null,\"inPlaceWaitDistanceThreshold\":null,\"parkIdleTime\":5}}]},\"traffic\":{\"policies\":[{\"id\":\"11F50A8EECC246669E4173319CBB8D2F\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"trafficMethod\":\"Venus\",\"trafficPlanPaused\":false,\"trafficPlanPausedOnFailedPlan\":false,\"trafficDevConfigStr\":null,\"pathReleaseMinDistance\":4.0,\"mapResEnvPointCloudEnabled\":false,\"mapResProhibitedLineEnabled\":true,\"mapResProhibitedZoneEnabled\":true}}]},\"tp1\":{\"policies\":[{\"id\":\"FAA8B7587D954575AC59317A4579ED5F\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"linkMinDistance\":1.0,\"linkMaxDistance\":200.0,\"reverseDeadlock\":true,\"enablePrevent\":false,\"preRotate\":true,\"enableMapf\":true,\"mapfType\":\"default\",\"enableDetour\":false,\"detourType\":\"auto\",\"enableDynamicBalancingStrategy\":false}}]},\"tp2\":{\"policies\":[{\"id\":\"8F44B40E59234674A91C9059818F2468\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"cbsHighW\":1.2,\"cbsLowW\":1.2}}]},\"charge\":{\"policies\":[{\"id\":\"6AEAA4E6D30E49ABA7BC4E0D1689C282\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"chargeOnly\":0.1,\"chargeNeed\":0.3,\"chargeOk\":0.6,\"chargeFull\":0.9,\"minChargingTime\":60,\"idleTime\":5,\"maintainCharge\":false,\"maintenanceChargeMode\":\"TimeBased\",\"maintenanceTimePeriodDays\":30,\"maintenanceBatteryCycleCount\":null,\"maintenanceScriptFunction\":null,\"maintenanceTargetSoc\":null,\"maintenanceHoldMinutes\":30,\"chargeStartTimeout\":10,\"chargeNavRetryTimes\":5}}]},\"parkPoints\":{\"policies\":[{\"id\":\"93F0EE900B6844FF8F3C94622010BDA5\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"points\":[]}}]},\"chargePoints\":{\"policies\":[{\"id\":\"E5D22107651E42529FB9C17EE38D419B\",\"name\":\"Default\",\"displayOrder\":0,\"defaultOne\":true,\"timeRange\":null,\"customizeRg\":null,\"config\":{\"points\":[]}}]},\"unloadExHandler\":{\"mode\":\"SendBack\",\"binQuery\":null,\"sort\":null,\"extraRules\":[]},\"unloadExEnabled\":false,\"cpnEnabled\":false,\"cpnDispatchPeriod\":null,\"selectConfig\":null},\"trafficConditions\":{},\"keepOrderNum\":null,\"randomOrdersOn\":false,\"replayOrdersStop\":true,\"doors\":{},\"lifts\":{\"lift1\":{\"id\":1,\"name\":\"lift1\",\"disabled\":false,\"mock\":true,\"online\":true,\"ut\":\"2026-01-13T09:27:48.684+00:00\",\"auto\":true,\"fault\":false,\"faultMsg\":\"\",\"ds\":[\"Closed\",\"Closed\",\"Closed\"],\"people\":false}},\"replyTimestamp\":1768296469100}",
    "id": "",
    "replyToId": "test-001",
    "userIds": null
}
```

## Query real-time data of the scene by Http

URL

POST /api/fleet/scenes/{sceneId}/query-all

Request Message

Same as websocket

Response Message

Same as websocket

## Get a single scene structure

URL

GET /api/fleet/scenes/schema/{id}

URL Parameter

| Field | Description | Type | Required | Remark |
| id | Scene ID | String | Yes |  |

Response Message

| Field | Description | Type | Remark |
| id | Scene ID | String |  |
| basic | Basic Information of the Scene | SceneBasic |  |
| newConfig | Scene Configuration | SceneConfigAll |  |
| structure | Scene Structure | SceneStructure |  |

SceneBasic

| Field | Description | Type | Remark |
| id | Scene ID | String |  |
| name | Scene Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| version | Version | Long |  |
| displayOrder | Display Order | Int |  |
| lastModifiedOn | Modification Date | Date |  |

SceneStructure

| Field | Description | Type | Remark |
| robotGroups | Robot Group | List<RobotGroup> |  |
| robotTags | Robot Label | List<RobotTag> |  |
| robots | Robot | List<SceneRobot> |  |
| areas | Area | List<SceneArea> |  |
| containerTypes | Container Type | List<SceneContainerType> |  |
| doors | Door Equipment | List<SceneDoor> |  |
| lifts | Elevator | List<SceneLift> |  |

RobotGroup

| Field | Description | Type | Remark |
| id | Robot Group ID | Int |  |
| name | Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| displayOrder | Display Order | Int |  |
| modelType | Robot Model | String | jack lifter, trans-fork handling forklift, height-fork stacking forklift, picking bin |
| icon | Icon | String |  |
| remark | Remarks | String |  |
| salverNotRotate | Does the tray of the robot group support rotation? | Boolean |  |
| fork | Is it a forklift? | Boolean |  |
| idleForkDownOnMove | The empty vehicle adjusts its height while moving | Boolean |  |
| loadedForkDownOnMove | The truck adjusts its height while moving | Boolean |  |
| idlerSafeHeight | Empty travel height | Double |  |
| cargoSafeHeight | Loaded travel height | Double |  |
| forkAdjDistBeforeLoad | Distance for fork preparation before picking up goods | Double |  |
| forkAdjDistBeforeUnLoad | Fork preparation distance before drop off | Double |  |
| motionModel | Motion Model | MotionModel |  |
| motionDirection | Exercise Type | MotionDirection |  |
| containerOversize | Container size exceeds robot chassis | Boolean |  |
| collisionModel | Collision Model of the Robot Group | RobotCollisionModel |  |
| robotModel | Robot Model | RobotModelRecord |  |
| rbk35 | Is it rbk with version 3.5? | Boolean |  |
| safeDistHead | Safety Distance (Front) | Double |  |
| safeDistTail | Safety Distance (Rear) | Double |  |
| safeDistLeft | Safety Distance (Left) | Double |  |
| safeDistRight | Safety Distance (Right) | Double |  |
| maxSpeed | Maximum Speed (No Load) | Double |  |
| maxBackSpeed | Maximum Reverse Speed (No Load) | Double |  |
| maxRotSpeed | Maximum rotation speed (no load) | Double |  |
| loadedMaxSpeed | Maximum speed (after loading) | Double |  |
| loadedMaxBackSpeed | Maximum reverse speed (after loading) | Double |  |
| loadedMaxRotSpeed | Maximum Rotation Speed (After Loading) | Double |  |

RobotTag

| Field | Description | Type | Remark |
| name | Label Name | String |  |

SceneArea

| Field | Description | Type | Remark |
| id | Region ID | String |  |
| name | Region Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| displayOrder | Display Order | Int |  |
| remark | Remarks | String |  |
| mergedMap | The merged map | AreaMap | AreaMap contains map elements such as points, paths, blocks, etc. |
| gmMap | Map corresponding to each robot group | Map<Int, AreaMap> |  |
| groupsMap | Map file records corresponding to each robot group | Map<Int, RobotAreaMapRecord> |  |
| ui | UI Configuration | UiConfig | Contains text and images of the area |

AreaMap

| Field | Description | Type | Remark |
| bound | Area Boundary | Rect |  |
| points | point | List<MapPoint> |  |
| paths | path | List<MapPath> |  |
| zones | Block | List<MapZone> |  |
| topoAreas | Topological Region | List<TopoArea> |  |
| bins | Storage Bin | List<SceneBin> |  |
| restrictedLines | No Entry Line | List<MapRestrictedLine> |  |
| sourceMaps | Name of the source map | List<String> |  |
| envPointCloud | Environmental Point Cloud | EnvPointCloud |  |
| svgMapFile | SVG File | String |  |

RobotAreaMapRecord

| Field | Description | Type | Remark |
| mapName | Map Name | String |  |
| mapFile | Map file storage path | String |  |
| mapMd5 | MD5 value of the map file | String |  |
| reportedMd5 | Only applicable to 3.5, MD5 reported by the robot | String |  |
| remark | Remarks | String |  |
| lastModifiedOn | Timestamp of the last modification of the map | Long |  |

SceneContainerType

| Field | Description | Type | Remark |
| id | ID | String |  |
| name | Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| displayOrder | Display Order | Int |  |
| remark | Remarks | String |  |
| imagePath | Image Path | String |  |
| height | Shelf height (height of 1 layer) | Double |  |
| radius | Radius of rotation | Double |  |
| legHeight | Shelf leg height (height of layer 0) | Double |  |
| groupCenterDistances | Distance between the center point of the shelf and the center point of the robot group model | Map<Int, Double> |  |
| outerWidth | Outer width of the container (length of the side in the y direction) | Double |  |
| outerLength | Length outside the container (length of the side in the x direction) | Double |  |
| width | Outer leg width | Double |  |
| length | External leg length | Double |  |
| legWidth | Leg Shape Width | Double |  |
| legLength | Leg Shape Length | Double |  |
| polygon | Outer contour polygon, required | Polygon |  |
| legs | Shelf Leg | List<Circle> |  |

SceneDoor

| Field | Description | Type | Remark |
| id | ID | Int |  |
| name | Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| areaId | Location Area | Int | A door can only belong to one area |
| controlledPathKeys | All paths under the door, for two-way roads, two entries should be filled | List<String> |  |
| openPre | Whether to open the door in advance | Boolean |  |
| openPreDist | Distance of early door opening | Double |  |
| controlledPointNames | At which points can the door be opened and closed | List<String> | and controlledPathKeys are mutually exclusive |
| x | X coordinate value of the automatic door in the map | Double |  |
| y | Y coordinate value of the automatic door in the map | Double |  |
| theta | Orientation of the automatic door in the map | Double |  |
| width | Width | Double |  |
| mock | Whether door is simulated | Boolean |  |
| adapterType | Adapter Type | DoorAdapterType | Enumeration type, with values as follows: / • / Plc / • / Script / • / Mock |
| fetchReportFunName | Custom script method for obtaining door status | String |  |
| openDoorFunName | Custom script method for controlling door opening | String |  |
| closeDoorFunName | Custom script method for controlling door closing | String |  |
| plcName | PLC Name | String |  |
| plcOpenDoor | Address for controlling door opening | PlcWriteCommand |  |
| plcCloseDoor | Address for controlling door closing | PlcWriteCommand |  |
| plcOpenedStatus | Address of door opening in place | PlcReadCommand |  |
| plcFaultStatus | Fault Signal Processing | PlcFaultCommand |  |
| needOpenReset | Is it necessary to open the door for reset? | Boolean |  |
| needCloseReset | Close door and reset | Boolean |  |
| closeResetInterval | Door closing reset interval | Long |  |
| pulse | Pulse Edge Trigger | Boolean |  |
| pulseHighInterval | High-level time of each pulse | Long |  |
| pulseLowInterval | Low-level time of each pulse | Long |  |

SceneLift

| Field | Description | Type | Remark |
| id | ID | Int |  |
| name | Name | String |  |
| disabled | Whether to deactivate | Boolean |  |
| mock | Whether to simulate | Boolean |  |
| adapterType | Adapter Type | LiftAdapterType | Enumeration type, with values as follows: / • / Script / • / Mock / • / JinBo |
| floors | Floor Configuration | List<LiftFloorConfig> |  |
| openDoorCost | Time taken for elevator door to open | Long |  |
| closeDoorCost | Time taken for elevator door to close | Long |  |
| changeFloorCost | Time taken for the elevator to reach the target floor | Long |  |
| keepOpenDuration | Time for elevator to remain open | Long |  |
| host | Host | String |  |
| port | Port | Int |  |
| reportFunName | Method name for the script to obtain the door status | String |  |
| openFunName | Method name for script door opening | String |  |
| closeFunName | Method name for script door closing | String |  |
| keepCalling | Whether the door opening signal is continuously sent when entering/leaving the elevator | Boolean |  |
| openDoorWaitingTimeout | Timeout for robot waiting for elevator | Timeout for robot waiting for elevator |  |

Request Example

```
### get scene structure
GET http://localhost:5173/api/fleet/scenes/schema/695CC8F12878603D13E98814
Content-Type: application/json
Cookie: Pycharm-e4ba248e=346b9c2a-5b5c-431d-bdb6-3ffd4a1a0d19; xzz-qyq=__admin__; xzz-qyq-5800=__admin__; xzz-qyx-5800=NDXQ6BeMf3DRtMKJ1lg8C9eL; xzz-qyx=qjwSx6e8LxmQm7e1sp1wsx7Q
```

Response Example

The data volume is too large to display

## Get scene configuration

URL

POST /api/fleet/scenes/{sceneId}/config

URL Parameter

| Field | Description | Type | Required | Remark |
| sceneId | Scene ID | String | Yes |  |

Response Message

SceneConfigAll

| Field | Description | Type | Remark |
| robot | Robot-related configuration strategies | SceneConfigSection<ScRobot> | Robot-related configuration information, such as: number of automatic reconnection attempts |
| dispatch | Configuration strategies related to order dispatching | SceneConfigSection<ScDispatch> |  |
| traffic | Traffic management-related configuration policies | SceneConfigSection<ScTraffic> |  |
| tp1 | Configuration strategy for tp1 | SceneConfigSection<ScTp1> |  |
| tp2 | Configuration strategy for tp2 | SceneConfigSection<ScTp2> |  |
| charge | Charging Strategy | SceneConfigSection<ScCharge> |  |
| parkPoints | List of docked points | SceneConfigSection<ScPoints> |  |
| chargePoints | List of charging points | SceneConfigSection<ScPoints> |  |
| cpnEnabled | Whether to enable optical communication | Boolean |  |
| cpnDispatchPeriod | Dispatch cycle of optical communication | Long |  |
| selectConfig | Configuration for batch selection of elements | String |  |
| unloadExHandler | Exception Handling | ScUnloadExHandler | Processing configuration after canceling a order when the goods have been picked up but not dropped off |
| unloadExEnabled | Whether to enable exception handling | Boolean |  |

SceneConfigSection

| Field | Description | Type | Remark |
| policies | Strategy List | List<SceneConfigPolicy<T>> | There will only be one default strategy |

SceneConfigPolicy<T>

| Field | Description | Type | Remark |
| id | id | String |  |
| name | Strategy Name | String |  |
| displayOrder | Serial Number | Int |  |
| defaultOne | Is it the default policy? |  | true is the default policy, and there is one and only one default policy |
| timeRange | Effective Time | EffectiveTimeRange |  |
| customizeRg | Customized robot group | CustomizeRobotGroup |  |
| config | Configuration Item | T | corresponds to the specific configuration type |

ScRobot

| Field | Description | Type | Remark |
| robotStateFetchDelay | Robot status acquisition interval, unit: milliseconds | Long |  |
| robotStateFailureNumToAutoConnect | Automatically reconnect after several consecutive read failures | Int |  |
| robotStateErrorToAutoReconnectMax | How many times at most for automatic reconnection | Int |  |
| noOpLog | Close operation records | Boolean |  |
| opLogKeepDays | Retention days for operation records | Int |  |
| noRbkMsgLog | Do not record messages with the robot | Boolean |  |
| disconnectIfRequestTimeout | Whether to disconnect if the request times out | Boolean |  |
| onPointOrPathDist | Precision at a point or on a path | Double |  |
| returnToPointOrPathDist | Return path accuracy | Double |  |
| stopRobotsIfDoorException | Make the robot stop immediately after the door goes offline or malfunctions | Boolean |  |
| stillCheckEnabled | Whether to enable stillness detection | Boolean |  |
| stillVec | Stationary Linear Velocity Threshold | Double |  |
| stillAngularVec | Static angular velocity threshold rad/s | Double |  |
| forceArrivePointAfterCancel | Force to the scheduled time after cancellation | Boolean |  |
| robotBrakeDistance | Robot braking distance, m | Double |  |

ScDispatch

| Field | Description | Type | Remark |
| dispatchMethod | Order Assignment Strategy | DispatchMethod | Enumeration type, with values as follows: / • / Greedy / • / KM |
| dispatchSort | Order Dispatch Sorting | List<String> | can specify sorting by certain fields |
| dispatchAcceptableTimeout | Maximum allowed waiting time for order dispatch | Long | Unit: second |
| withdrawnMinCost | Minimum cost difference for reassigning orders | Double |  |
| parkingPaused | Suspended Docking | Boolean |  |
| chargingPaused | Pause charging | Boolean |  |
| parkingCollisionCheckMode | Docking Charging Collision Detection Mode | CollisionCheckMode | Enumeration type, with values as follows: / • / None, None (default) / • / TargetPoint, only considering the final position / • / TargetPath, considering the final position and entry path |
| noReallocation | Disable Reassignment | Boolean |  |
| robotPlanPausedOnSelfReportErrorOrFatal | When the robot reports an Error or Fatal error, pause the robot's order dispatch. | Boolean |  |
| notCancelRobot | When canceling the order step, do not send a cancel navigation command to the robot | Boolean |  |
| inPlaceWaitSec | Waiting time in place | Double | Unit: seconds, null indicates the default of 10s, 0 indicates disabled |
| inPlaceWaitDistanceThreshold | Order acceptance distance threshold (path distance) | Double | null indicates the default value of 0 and must be greater than or equal to 0 |
| parkIdleTime | Idle time before generating docking tasks | Int | Unit: s |

ScTraffic

| Field | Description | Type | Remark |
| trafficMethod | Traffic Management Strategy | TrafficMethod | Enumeration type, with values as follows: / • / Distributed，即 TP1 / • / Venus，即 TP2 |
| trafficPlanPaused | Suspend traffic management planning | Boolean |  |
| trafficPlanPausedOnFailedPlan | Planning failed, paused, continue planning | Boolean |  |
| trafficDevConfigStr | Advanced Traffic Management Configuration | String |  |
| pathReleaseMinDistance | Minimum distance to be sent (meters) | Double | Ensure the robot has sufficient buffer |
| mapResEnvPointCloudEnabled | Map Resource Management and Control: Enable Environmental Point Cloud | Boolean |  |
| mapResProhibitedLineEnabled | Map Resource Management and Control: Enable No-Entry Lines | Boolean |  |
| mapResProhibitedZoneEnabled | Map Resource Management and Control: Enable No-Go Zone | Boolean |  |
| enableFaultVehicleDetour | Enable fault bypass | Boolean |  |
| faultVehicleTimeout | Timeout for stationary malfunctioning vehicle | Int | Unit: seconds. After exceeding this time, the following vehicle will attempt to bypass. |
| maxDetourDistance | Maximum detour distance of the faulty vehicle | Double | Unit: meter, continue waiting if exceeded |
| enableWorkingVehicleDetour | Allow robots to take detours | Boolean |  |
| workingVehicleWaitTimeout | Wait Timeout | Int | Unit: seconds, the maximum waiting time of the following vehicle for the working vehicle |
| maxWorkingDetourDistance | Maximum detour distance of the work vehicle | Double | Unit: meter, continue waiting if exceeded |

ScTp1

| Field | Description | Type | Remark |
| linkMinDistance | Deadlock Loop Push Minimum Distance | Double |  |
| linkMaxDistance | Maximum distance of deadlock loop push | Double |  |
| reverseDeadlock | Reverse Unlock | Boolean |  |
| enablePrevent | Whether to enable deadlock prevention | Boolean |  |
| preRotate | Preceding circle simultaneous application | Boolean |  |
| enableMapf | Whether to enable global planning | Boolean |  |
| mapfType | Global planning algorithm strategy | String |  |
| detourType | Detour Strategy | String | has the following values: / • / auto / • / manual |
| enableDynamicBalancingStrategy | Dynamic Equilibrium Strategy | Boolean |  |

ScTp2

| Field | Description | Type | Remark |
| cbsHighW | All bounded optimal parameters solved by robots | Double | This parameter can limit the cost of the paths of all robots being solved to no more than a certain multiple of the optimal solution. In many cases, it is not necessary to find the best path planning; being good enough suffices. |
| cbsLowW | Bounded optimal parameters solved by a single robot | Double | This parameter can limit the cost of the path for a single robot being solved to no more than a certain multiple of the optimal solution. For example, if this parameter is set to 1.5, it means that the cost of the solved path is limited to no more than 1.5 times the theoretical optimal solution. |

ScCharge

| Field | Description | Type | Remark |
| chargeOnly | Strong charging battery level | Double |  |
| chargeNeed | Rechargeable battery level | Double |  |
| chargeOk | OK Battery Level | Double |  |
| chargeFull | Full battery level | Double |  |
| minChargingTime | Minimum charging time | Int |  |
| idleTime | Idle time s before generating charging task | Int |  |
| maintainCharge | Start maintenance charging | Boolean |  |
| maintainLoop | Maintenance charging cycle count | Int |  |
| chargeStartTimeout | Charging start timeout | Long |  |

ScPoints

| Field | Description | Type | Remark |
| points | Bound point | List<String> |  |

ScUnloadExHandler

| Field | Description | Type | Remark |
| mode | Drop off method | UnloadExHandlerMode | Enumeration type, with values as follows: / • / ManualAssign, manually select storage bin / • / SendToDistricts, send to the designated storage bin / • / SendBack to the original storage bin |
| binQuery | Storage Bin Matching Conditions | ComplexQuery |  |
| sort | Sorting | String | Multiple, comma-separated |
| extraRules | Special handling rules | List<ScUnloadExtraRules> |  |

ScUnloadExtraRules

| Field | Description | Type | Remark |
| displayOrder | Frontend sorting field |  |  |
| id | Frontend marker element |  |  |
| name | Special Handling Rule Name |  |  |
| mode | Drop off method | UnloadExHandlerMode | Enumeration type, with values as follows: / • / ManualAssign, manually select storage bin / • / SendToDistricts, send to the designated storage bin / • / SendBack to the original storage bin |
| binQuery | Storage Bin Matching Conditions | ComplexQuery |  |
| sort | Sorting | String | Multiple, comma-separated |
| containerQuery | Container Matching Conditions | ComplexQuery |  |

ComplexQuery

| Field | Description | Type | Remark |
| type | Query Type | ComplexQueryType | Enumeration type, with values as follows: / • / Compound, Combined Query / • / General, General Query / • / All, query all |
| or | OR query | Boolean |  |
| not | Not query | Boolean |  |
| operator | Query Method | ComplexQueryOperator | Enumeration type, with values as follows: / • / Eq, equal to / • / Ne, not equal to / • / Gt, greater than / • / ... |
| field1 | Query Field 1 | String |  |
| field2 | Query Field 2 | String |  |
| value | Query value | Any |  |
| items | Subcondition | MutableList<ComplexQuery> |  |

## Query Robot Distance to Point

URL

POST /api/fleet/scenes/{sceneId}/calc-move-costs

Request Body

| Field | Description | Type | Required | Remark |
| robotName | Robot name | String | Yes |  |
| loc | Target point | String | Yes |  |

Example

```
{
    "sim_02":["LM65", "LM25"],
    "sim_01":["LM24"]
}
```

Response Body

| Field | Description | Type | Required | Remark |
| robotName | Robot name | String |  |  |
| loc | Target point | String |  |  |
| distance | Distance to the target point | Double |  | Return -1 if the point is disconnected or doesn't exist |

Example

```
{
    "sim_01": {
        "LM24": 24.95342190503983
    },
    "sim_02": {
        "LM25": 25.484421905039827,
        "LM65": 42.493424455628734
    }
}
```

# Map

## Disable or enable map elements

URL

POST /api/fleet/scenes/{sceneId}/area-map/update-element-disabled/{areaId}

Request Message

List<UpdateMapElementDisabledReq>

UpdateMapElementDisabledReq

| Field | Description | Type | Required | Remark |
| elements | List of elements | List<MapElement> | Yes |  |
| disabled | Disabled | Boolean | Yes | true means disabled; false means enabled. |

MapElement

| Field | Description | Type | Required | Remark |
| type | Element type | ElementType | Yes | Enumeration type, with the following values： / • / Point / • / Path / • / Zone / • / Bin |
| key | The unique identifier for an element | String | Yes |  |

Request Example

```
{
    "disabled":false,
    "elements":[
  {
    "type": "Point",
    "key": "LM423"
  },
  {
    "type": "Point",
    "key": "LM424"
  },
  {
    "type": "Point",
    "key": "LM433"
  },
  {
    "type": "Path",
    "key": "LM423->LM424"
  },
  {
    "type": "Path",
    "key": "LM424->LM423"
  },
  {
    "type": "Path",
    "key": "LM424->LM433"
  },
  {
    "type": "Path",
    "key": "LM433->LM424"
  }
]
}
```

Response Message

None.

## Query Disabled Locations

URL

GET /api/fleet/scenes{sceneId}/area-map/disabled-points

URL Params

| Field | Description | Type | Required | Remark |
| sceneId | Scene Id | String | Yes |  |

Response Message

| Field | Description | Type | Remark |
| id | Name of the disabled location | String |  |

Response Example

```
[
  {"id": "LM423"},
  {"id": "LM424"}
]
```

## Query Disabled Paths

URL

GET /api/fleet/scenes{sceneId}/area-map/disabled-paths

URL Params

| Field | Description | Type | Required | Remark |
| sceneId | Scene Id | String | Yes |  |

Response Message

| Field | Description | Type | Remark |
| id | Name of the route | String | Formed by placing a '-' between the names of the starting point and the ending point. |

Response Example

```
[
    {
        "id": "LM423-LM424"
    },
    {
        "id": "LM424-LM433"
    },
    {
        "id": "LM424-LM423"
    },
    {
        "id": "LM433-LM424"
    }
]
```

# External Map Resource Application

## External map resource application

Incrementally apply for external resources, reentrant.

Note: Whoever applies must be the one to release.

One request only allows the same owner to apply for resources in a certain area of a scene.

URL

POST  /api/fleet/external-map-res/request

Request Message

List<MapResourceUnit>

MapResourceUnit

| Field | Description | Type | Required | Remark |
| unitId | Unit ID | String | Yes | Each application must be unique; it is recommended to use UUID |
| owner | Owner | String | Yes | can be a robot name or an external system name. / Constraints: During implementation, the name of an external system cannot be the same as that of a machine, and the names of different external systems must be unique. If it is an in-system robot, use the name of the in-system robot. |
| reason | Reason | String | No | Fill in the reason for the application, default can be filled with " " |
| sceneId | Scene ID | String | No | When applying for external space resources, fill in the ID of the scene in which the application is being made. If left blank, the system will search for the relevant scene based on sceneName. |
| sceneName | Scene Name | String | No | This field will only take effect when sceneId is not used. / When applying for external space resources, fill in the name of the scene in which the application is being made. If left blank, the fleet system will select one from the enabled scenes. / If multiple enabled scenes exist, explicit scene information must be specified. |
| areaId | Region ID | Int | No | refers to the area ID within the current scene, which indicates the specific area within a scene where external space resources are to be applied for. If left blank, the current area of the scene will be found based on the areaName. |
| areaName | Region Name | String | No | This field will only take effect when areaId is not used. / refers to the name of the region within the specified scene, i.e., the region within which scene to apply for external space resources. If left blank, the fleet system will select an Available Zone from the affiliated scene. / If there are multiple enabled zones in the target scene, explicit zone information must be specified. |
| pointNames | Occupied Point | List<String> | No | Apply for the spatial resources of the collection of application points (names), which by default occupies a rectangular space within a 0.05m range of the point. See the example below. |
| pathKeys | Occupied Path | List<String> | No | Apply for the spatial resources of the route set, which by default occupies the space within a 0.05m range of the route. See the example below. |
| spatialZones | Occupied Space Area | List<Polygon> | No | Apply for space resources |

Polygon

| Field | Description | Type | Required | Remark |
| points | Set of coordinates | List<Point2D> | Yes | Vertex coordinates of each polygon |
| type | Type | PolygonShape | Yes | Type of Polygon / PolygonShape -> Polygon / Other  -> Other Types / Rect -> Rectangle |

Point2D

| Field | Description | Type | Required | Remark |
| x | X Coordinate | Double | Yes |  |
| y | Y Coordinate | Double | Yes |  |

Response Message

A result of true indicates that the application was successful; false indicates that the application failed, and in some cases, it will also describe  the reason for the failure :

| Serial Number | Reasons for failure |
| 1 | owner cannot be empty |
| 2 | units cannot be empty |
| 3 | Resources from the same application must belong to the same area of the same scene, and the owner must also be the same |
| 4 | The scene with ID "aaa" has been deactivated |
| 5 | There is no scene with ID "aaa" |
| 6 | The scene named "bbb" has been deactivated |
| 7 | There is no scene named "bbb" |
| 8 | scenes that are not enabled |
| 9 | Multiple enabled scenes exist, please provide clear scene information |
| 10 | The area with ID 1 in the target scene (ID=aaa, name=bbb) has been deactivated, and the area name is ccc |
| 11 | The area named ccc in the target scene (ID=aaa, name=bbb) has been deactivated |
| 12 | There is no area with ID 1 in the target scene (ID=aaa, name=bbb) |
| 13 | There is no area named ccc in the target scene (ID=aaa, name=bbb) |
| 14 | All regions in the target scene (ID=aaa, name=bbb) have been disabled |
| 15 | The target scene (ID=aaa, name=bbb) has multiple enabled regions. Please provide clear region information. |
| 16 | Some of the points or routes in the application do not exist within the target area, Scene ID=aaa, Scene Name=bbb, Area ID=1, Area Name=ccc |
| 17 | The requested resource (unitId=a-004-327) has been occupied by owner=AMB-06 |

Request Example

Apply for occupancy of a point

```
[
    {
        "unitId": "a-004-1",
        "owner": "AMB-06",
        "sceneId": "685A06C1373D9D2CFD46D1A4",
        "areaId": 0,
        "pointNames": [
            "AP1090",
            "AP1089",
            "AP1088"
        ]
    }
]
## request without sceneId or areaId
[
    {
        "unitId": "a-004-327",
        "owner": "Box-02",
        "pointNames": [
            "AP5",
            "LM29"
        ]
    }
]
```

Apply for occupancy of the path

```
[
    {
        "unitId": "a-004-1",
        "owner": "AMB-06",
        "sceneId": "685A06C1373D9D2CFD46D1A4",
        "areaId": 0,
        "pathKeys": [
            "AP33->LM32",
             "AP16->LM22"
        ]
    }
]
[
    {
        "unitId": "a-004-327",
        "owner": "Box-02",
        "pathKeys": [
            "AP5->AP6"
        ]
    }
]
```

Apply for Occupying Space Area

```
[
    {
        "unitId": "a-004-3",
        "owner": "AMB-06",
        "sceneId": "685A06C1373D9D2CFD46D1A4",
        "areaId": 0,
        "spatialZones":[
            {"points":[{"x":4.386,"y":-31.06},{"x":6.386,"y":-31.06},{"x":6.386,"y":-33.06},{"x":4.386,"y":-33.06}],"type":"Other"}
        ]
    }
]
[
    {
        "unitId": "a-004-327",
        "owner": "Box-02",
        "spatialZones":[
            {"points":[{"x":4.386,"y":-31.06},{"x":6.386,
            "y":-31.06},{"x":6.386,"y":-33.06},{"x":4.386,"y":-33.06}],"type":"Other"}
        ]
    }
]
```

Response Example

Example of a successful response

```
{
    "ok": true
}
```

Example of a failed response - no reason for failure

```
{
    "ok": false
}
```

Example of a failed response - with a reason for failure

```
{
  "args": [],
  "code": "errExternalMapResOwnerBlank",
  "message": "owner 不能为空"    // language depends on the m4 language setting
}
```

## External map resource release

Release some or all resources via "unitId".

URL

POST /api/fleet/external-map-res/release

Request Message

The collection of "unitIds" requesting resource release is of type List<String>.

Response Message

| Field | Description | Type | Remark |
| ok | Final status of resource release | Boolean |  |
| failedUnitIds | Set of unitIds that failed to release | Set<String> |  |
| notFoundUnitIds | Set of non-existent unitIds | Set<String> |  |

Response Example

```
## All resources released successfully
{
    "ok": true,
    "failedUnitIds": [],
    "notFoundUnitIds": []
}
## Non-existent resources do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [],
    "notFoundUnitIds": ["a-004-6"]
}
## Failed releases do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [ "a-004-6"],
    "notFoundUnitIds": []
}
```

Request Example

```
["a-004-3"]
```

## Release external map resources according to the owner

Release external resources through the owner.

URL

POST /api/fleet/external-map-res/release-by-owner

Request Message

| Field | Description | Type | Required | Remark |
| owner | Owner | String | Yes | Owner, the owner name used when previously applying for resources |
| sceneId | Scene ID | String | No |  |
| sceneName | Scene Name | String | No | This field is only effective when sceneId is not used. |
| areaId | Region ID | Int | No |  |
| areaName | Region Name | String | No | This field is only valid when areaId is not used. |

Response Message

| Field | Description | Type | Remark |
| ok | Final status of resource release | Boolean |  |
| failedUnitIds | Set of unitIds that failed to release | Set<String> |  |
| notFoundUnitIds | Set of non-existent unitIds | Set<String> |  |

Response Example

```
## All resources released successfully
{
    "ok": true,
    "failedUnitIds": [],
    "notFoundUnitIds": []
}
## Non-existent resources do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [],
    "notFoundUnitIds": ["a-004-6"]
}
## Failed releases do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [ "a-004-6"],
    "notFoundUnitIds": []
}
```

Request Example

Release all resources already requested by AMB-06

```
{
    "owner":"AMB-06"
}
```

Release all resources in Scene A (sceneId is A) that have been applied for by AMB-06

```
{
    "owner":"AMB-06",
    "sceneId": "A"
}
```

Release all resources in the B scene (sceneName is B) that AMB-06 has already applied for

```
{
    "owner":"AMB-06",
    "sceneName": "B"
}
```

## Release all external map resources

Release all externally applied resource interfaces previously requested. Use with caution, as accidental deletion may occur when multiple external requests are made.

URL

POST  /api/fleet/external-map-res/release-all

Request Message

None.

Response Message

| Field | Description | Type | Remark |
| ok | Final status of resource release | Boolean |  |
| failedUnitIds | Set of unitIds that failed to release | Set<String> |  |
| notFoundUnitIds | Set of non-existent unitIds | Set<String> |  |

Response Example

```
## All resources released successfully
{
    "ok": true,
    "failedUnitIds": [],
    "notFoundUnitIds": []
}
## Non-existent resources do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [],
    "notFoundUnitIds": ["a-004-6"]
}
## Failed releases do not affect the release of others
{
    "ok": false,
    "failedUnitIds": [ "a-004-6"],
    "notFoundUnitIds": []
}
```